import logging
import os
from itertools import combinations
from pathlib import Path
from typing import Annotated

import uvicorn
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

import alignment
import scanner
import solver


SERVE_UI = os.getenv("RUBIQ_SERVE_UI") == "1"
app = FastAPI(title="RubiQ API")

# Both Vite's local proxy and the hosted UI use same-origin API requests.
if SERVE_UI:
    @app.exception_handler(RequestValidationError)
    async def invalid_request(request: Request, exc: RequestValidationError):
        # Validation details can contain the original camera frame.
        return JSONResponse({"message": "Invalid scan or cube data."}, status_code=422)

    @app.middleware("http")
    async def hosted_requests(request: Request, call_next):
        if request.method == "POST":
            if request.headers.get("content-type", "").split(";")[0].strip().lower() != "application/json":
                return JSONResponse({"message": "Expected JSON."}, status_code=415)
            # Browser uploads are fixed-size JSON. Limit them before parsing.
            size = request.headers.get("content-length", "")
            if not size.isdecimal():
                return JSONResponse({"message": "Content length required."}, status_code=411)
            if len(size) > 7 or int(size) > 1024 * 1024:
                return JSONResponse({"message": "Request too large."}, status_code=413)
        response = await call_next(request)
        response.headers["Permissions-Policy"] = "camera=(self), microphone=()"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

Channel = Annotated[int, Field(ge=0, le=255)]
RGB = tuple[Channel, Channel, Channel]
FaceSamples = Annotated[list[RGB], Field(min_length=9, max_length=9)]


class ScanRequest(BaseModel):
    image: str
    track: bool = False
    previous: dict[str, FaceSamples] = Field(default_factory=dict, max_length=5)


class ReviewRequest(BaseModel):
    faces: dict[str, FaceSamples]


class Alternative(BaseModel):
    face: str
    index: int = Field(ge=0, le=8)
    color: str = Field(pattern="^[WROYGB]$")


class CheckRequest(BaseModel):
    faces: dict[str, list[str]]
    alternatives: list[Alternative] = Field(default_factory=list, max_length=48)
    auto_align: bool = False


class CubeRequest(BaseModel):
    # Older callers can still supply six base64 images.
    faces: dict[str, list[str]] | dict[str, str]


@app.get("/api/health")
def health_check():
    return {"status": "Backend is online"}


@app.post("/api/scan")
def scan_single_face(req: ScanRequest):
    try:
        if req.track:
            result = scanner.track_face(req.image)
            if not result["valid"]:
                return result
        else:
            result = {"valid": True, "samples": scanner.measure_face(req.image)}
    except ValueError as exc:
        return {"valid": False, "message": str(exc)}
    samples = result["samples"]
    for face, saved in req.previous.items():
        if scanner.repeated_face(samples, saved):
            return {"valid": False, "duplicate": True, "duplicateFace": face, "message": (
                f"{face} already captured. Show the next center in even light."
            )}
    readings = scanner.calibrate({**req.previous, "current": samples})
    current = readings.pop("current")
    return {**result, **current, "previous": readings}


@app.post("/api/review")
def review_cube(req: ReviewRequest):
    if set(req.faces) != set(solver.FACE_COLORS):
        return {"status": "error", "message": "Scan all six faces before reviewing."}
    return {"status": "success", "faces": scanner.calibrate(req.faces)}


def suggested_changes(req):
    # Only offer a unique, physically valid repair among the uncertain readings.
    # Never change centers, user-edited stickers or the stored scan here.
    candidates = [item for item in req.alternatives
                  if item.index != 4 and item.face in req.faces
                  and item.index < len(req.faces[item.face])]
    for count in (1, 2):
        match = None
        for changes in combinations(candidates, count):
            corrected = {name: side.copy() for name, side in req.faces.items()}
            for item in changes:
                corrected[item.face][item.index] = item.color
            if req.auto_align:
                if not next(alignment.layouts(corrected), None):
                    continue
            else:
                try:
                    solver.build_cube_string(corrected)
                except ValueError:
                    continue
            if match is not None:
                return []
            match = changes
        if match:
            return match
    return []


@app.post("/api/validate")
def validate_cube(req: CheckRequest):
    if req.auto_align:
        layouts = list(alignment.layouts(req.faces))
        if layouts:
            return {"valid": True, "layouts": layouts, "suggestions": []}
        message = "Check the sticker colors or rescan a face. No rotation fits all six faces."
        if len({side[4] for side in req.faces.values() if len(side) == 9}) != 6:
            message = "Each face needs a different center. Check the centers or rescan a face."
        elif any(sum(side.count(c) for side in req.faces.values()) != 9 for c in "WROYGB"):
            message = "Each color needs exactly nine stickers. Check the highlighted counts."
        return {"valid": False, "message": message, "suggestions": suggested_changes(req)}
    try:
        solver.build_cube_string(req.faces)
    except ValueError as exc:
        return {"valid": False, "message": str(exc), "suggestions": suggested_changes(req)}
    return {"valid": True, "suggestions": []}


@app.post("/api/solve")
def solve_cube(payload: CubeRequest):
    faces = payload.faces
    try:
        if set(faces) != set(solver.FACE_COLORS):
            raise ValueError("Scan all six faces before solving.")
        if isinstance(faces["Front"], str):
            samples = {name: scanner.measure_face(image) for name, image in faces.items()}
            faces = {name: side["colors"] for name, side in scanner.calibrate(samples).items()}
        cube_string = solver.build_cube_string(faces)
    except ValueError as exc:
        return {"status": "error", "message": str(exc)}

    try:
        solution = solver.solve(cube_string)
    except Exception:
        logging.exception("Solver failed")
        return {"status": "error", "message": "The solver could not finish. Review the faces and retry."}
    return {"status": "success", "message": "Cube solved", "cube_string": cube_string,
            "solution": solution}


if SERVE_UI:
    # Register the built frontend last so the API routes take precedence.
    dist = Path(__file__).resolve().parents[1] / "frontend" / "dist"
    app.mount("/", StaticFiles(directory=dist, html=True), name="frontend")
else:
    app.add_api_route("/", health_check, include_in_schema=False)


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)

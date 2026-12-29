from collections import Counter
from threading import Lock

from rubik_solver import utils
from rubik_solver.CubieCube import DupedCorner, DupedEdge, FlipError, ParityError, TwistError
from rubik_solver.NaiveCube import NaiveCube


# rubik_solver expects ULFRBD in these fixed colors, independent of the
# orientation or color scheme of the physical cube.
FACE_COLORS = {"Top": "y", "Left": "b", "Front": "r", "Right": "g", "Back": "o", "Bottom": "w"}
SOLVED = "".join(color * 9 for color in FACE_COLORS.values())
# Kociemba's Search class stores its working arrays on the class.
search_lock = Lock()


def build_cube_string(faces):
    if set(faces) != set(FACE_COLORS) or any(len(side) != 9 for side in faces.values()):
        raise ValueError("Check that all six faces have nine stickers.")
    counts = Counter(color for face in faces.values() for color in face)
    if counts != Counter({color: 9 for color in "WROYGB"}):
        raise ValueError("Each color needs exactly nine stickers. Check the highlighted counts.")
    mapping = {faces[name][4]: color for name, color in FACE_COLORS.items()}
    if len(mapping) != 6:
        raise ValueError("Each center must be a different color. Check for a repeated face.")
    cube_string = "".join(mapping[color] for face in FACE_COLORS for color in faces[face])
    cube = NaiveCube()
    cube.set_cube(cube_string)
    facelets = cube.to_face_cube()
    pieces = facelets.toCubieCube()
    try:
        pieces.verify()
    except (DupedCorner, DupedEdge, FlipError, ParityError, TwistError) as exc:
        raise ValueError(
            "These stickers don’t form a possible cube. Check the colors and the "
            "rotation of each face, especially the top and bottom."
        ) from exc
    # The library can substitute a default piece for an unrecognized one.
    for positions, identities, orientations, palette in (
        (facelets.cornerFacelet, pieces.cp, pieces.co, facelets.cornerColor),
        (facelets.edgeFacelet, pieces.ep, pieces.eo, facelets.edgeColor),
    ):
        for slots, piece, offset in zip(positions, identities, orientations):
            actual = [facelets.f[index] for index in slots]
            if actual[offset:] + actual[:offset] != list(palette[piece]):
                raise ValueError("Check the colors and orientation of the scanned faces.")
    return cube_string


def solve(cube_string):
    if cube_string == SOLVED:
        return ""
    with search_lock:
        moves = utils.solve(cube_string, "Kociemba")
    return " ".join(str(move) for move in moves)

import base64
from colorsys import rgb_to_hsv
from itertools import permutations

import cv2
import numpy as np

import tracking


# Median RGB values measured on the six reference photos. Each scan replaces
# these starting points with its own center measurements as they become available.
REFERENCES = {
    "W": (208, 220, 228),
    "R": (252, 22, 63),
    "O": (253, 150, 70),
    "Y": (241, 226, 3),
    "G": (106, 231, 135),
    "B": (7, 153, 230),
}
CELL = 90
GREEN_LEAD = 0.16


def hsv(rgb):
    hue, saturation, value = rgb_to_hsv(*rgb)
    return hue * 360, saturation, value / 255


def hue_gap(first, second):
    return abs((first - second + 180) % 360 - 180)


def distance(first, second):
    h1, s1, v1 = first
    h2, s2, v2 = second
    # Hue becomes unreliable close to white. Keep the influence of shadows small.
    hue = hue_gap(h1, h2) * min(1, s1 / 0.45, s2 / 0.45)
    saturation_weight = 28 if min(s1, s2) > 0.5 else 65
    return (hue**2 + (saturation_weight * (s1 - s2))**2 + (9 * (v1 - v2))**2)**0.5


def green_excess(rgb):
    red, green, blue = rgb
    return (green - max(red, blue)) / max(1, green)


def repeated_face(first, second):
    h1, s1, _ = hsv(first[4])
    h2, s2, _ = hsv(second[4])
    if min(s1, s2) < 0.38:
        # Washed-out mint green can be almost as bright as a white center.
        green1 = green_excess(first[4]) > GREEN_LEAD
        green2 = green_excess(second[4]) > GREEN_LEAD
        if green1 or green2:
            return green1 and green2
        return max(s1, s2) < 0.45
    gap = hue_gap(h1, h2)
    warm = hue_gap(h1, 25) < 55 or hue_gap(h2, 25) < 55
    if not warm:
        return gap < 24
    if gap >= 14:
        return False
    # Red and orange centers can be very close. Use the surrounding pattern
    # to recognize a repeated mixed face even if the camera changes exposure.
    original = [hsv(rgb) for rgb in first]
    if all(distance(color, original[4]) < 16 for color in original):
        return gap < 4
    candidate = [hsv(rgb) for rgb in second]
    for _ in range(4):
        if sum(distance(a, b) < 16 for a, b in zip(original, candidate)) >= 8:
            return True
        candidate = [candidate[i] for i in (6, 3, 0, 7, 4, 1, 8, 5, 2)]
    return False


def has_grid(image):
    # Look for long seams near both internal divisions in both directions.
    # Color edges work on stickerless cubes, dark grooves on solid-color sides.
    smooth = cv2.GaussianBlur(image, (5, 5), 0).astype(np.int16)
    for view in (smooth, smooth.transpose(1, 0, 2)):
        change = np.max(np.abs(view[:, 4:] - view[:, :-4]), axis=2)
        for boundary in (CELL, 2 * CELL):
            hits = 0
            for row in range(3):
                start = row * CELL
                band = change[start + 20:start + 70, boundary - 23:boundary + 19]
                if np.median(np.max(band, axis=1)) >= 19:
                    hits += 1
            if hits < 2:
                return False
    return True


def decode_frame(image_data):
    try:
        raw = base64.b64decode(image_data.split(",")[-1], validate=True)
        frame = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
    except (ValueError, cv2.error):
        frame = None
    if frame is None or min(frame.shape[:2]) < 90:
        raise ValueError("Could not read the camera frame. Check the camera and retry.")

    return frame


def measure_face(image_data):
    # The original API accepts an already cropped photo of a face.
    frame = decode_frame(image_data)
    image = cv2.resize(frame, (3 * CELL, 3 * CELL), interpolation=cv2.INTER_AREA)
    if not has_grid(image):
        raise ValueError("Line up all nine squares with the grid and hold the face flat.")
    return sample_stickers(image)[0]


def sample_stickers(image):
    samples = []
    spreads = []
    for row in range(3):
        for column in range(3):
            y, x = row * CELL, column * CELL
            patch = image[y + 22:y + 68, x + 22:x + 68, ::-1].reshape(-1, 3)
            # Ignore the middle of a possible logo on the center cap.
            if row == column == 1:
                patch = patch.reshape(46, 46, 3)
                patch = np.concatenate((patch[:10], patch[-10:])).reshape(-1, 3)
            # Skip specular highlights on colored stickers. A genuinely white
            # patch has no consistent group of more saturated pixels.
            brightness = patch.max(axis=1)
            saturation = np.ptp(patch, axis=1) / np.maximum(brightness, 1)
            low, high = np.percentile(brightness, [12, 90])
            usable = (brightness >= low) & (brightness <= high)
            colored = usable & (saturation > 0.25)
            if colored.mean() > 0.35:
                usable &= saturation >= 0.6 * np.median(saturation[colored])
            pixels = patch[usable]
            median = np.median(pixels, axis=0)
            if max(median) < 52 or (max(median) < 94 and np.ptp(median) < 26):
                raise ValueError("Add a little more light and keep your fingers off the face.")
            variation = np.max(np.abs(pixels - median), axis=1)
            spread = np.percentile(variation, 80)
            if spread > 40 or (median.min() > 248 and np.mean(patch.min(axis=1) > 248) > 0.85):
                raise ValueError("Reduce glare or move away from direct light.")
            spreads.append(spread)
            samples.append(median.astype(int).tolist())
    return samples, float(max(spreads))


def track_face(image_data):
    frame = decode_frame(image_data)
    size = min(frame.shape[:2])
    if frame.shape[0] != frame.shape[1]:
        raise ValueError("Use a square camera preview.")
    if size > 540:
        frame = cv2.resize(frame, (540, 540), interpolation=cv2.INTER_AREA)
        size = 540
    problem = None
    for quad in tracking.candidates(frame):
        face = tracking.straighten(frame, quad, 3 * CELL)
        if not has_grid(face):
            continue
        grid = tracking.overlay(quad, size)
        try:
            samples, spread = sample_stickers(face)
        except ValueError as exc:
            problem = {"valid": False, "grid": grid, "message": str(exc)}
            continue
        sharpness = cv2.Laplacian(cv2.cvtColor(face, cv2.COLOR_BGR2GRAY), cv2.CV_32F).var()
        if sharpness < 6:
            problem = {"valid": False, "grid": grid, "message": "Bring the face into focus."}
            continue
        _, photo = cv2.imencode(".jpg", face, [cv2.IMWRITE_JPEG_QUALITY, 92])
        return {
            "valid": True, "samples": samples, "grid": grid,
            "quality": float(np.log1p(sharpness) - spread / 15),
            "photo": "data:image/jpeg;base64," + base64.b64encode(photo).decode("ascii"),
        }
    return problem or {"valid": False, "message": "Show all nine stickers and move a little closer."}


def chroma(samples):
    # Compare Lab a/b at the same exposure so shadows do not dominate matching.
    rgb = np.float32(samples)
    rgb /= np.maximum(rgb.max(axis=1, keepdims=True), 1)
    return cv2.cvtColor(rgb[None], cv2.COLOR_RGB2LAB)[0, :, 1:]


def color_costs(samples, profile):
    """Measure each RGB sample against the current camera's six references."""
    reference_lab = chroma(list(profile.values()))
    reference_hsv = {name: hsv(rgb) for name, rgb in profile.items()}
    costs = []
    for rgb, lab in zip(samples, chroma(samples)):
        measured = hsv(rgb)
        hue, saturation, _ = measured
        gaps = np.linalg.norm(reference_lab - lab, axis=1)
        scores = {name: distance(measured, ref) + 0.15 * float(gap)
                  for (name, ref), gap in zip(reference_hsv.items(), gaps)}

        # A white reflection reduces saturation but preserves the green lead.
        # Conversely a weak tint should not turn a neutral sticker green.
        excess = green_excess(rgb)
        if 90 <= hue <= 162 and excess > GREEN_LEAD:
            green_hue = reference_hsv["G"][0]
            scores["G"] = min(scores["G"], hue_gap(hue, green_hue) * 0.55 + 9)
            scores["W"] += 22
        elif saturation < 0.20:
            scores["G"] += 20

        # Yellow retains more green relative to red than orange. Compare that
        # ratio and the residual blue against this cube, even under warm light.
        if 24 <= hue <= 75 and saturation > 0.40:
            blue_weight = 65 if hue >= 30 else 30
            for name in ("Y", "O"):
                red, green, blue = profile[name]
                green_gap = abs(rgb[1] / max(rgb[0], 1) - green / max(red, 1))
                blue_gap = abs(rgb[2] / max(rgb[0], 1) - blue / max(red, 1))
                scores[name] += 10 * green_gap + blue_weight * blue_gap
        costs.append(scores)
    return costs


def classify(samples, profile):
    colors, uncertain, alternatives = [], [], {}
    for index, scores in enumerate(color_costs(samples, profile)):
        first, second = sorted(scores, key=scores.get)[:2]
        colors.append(first)
        margin = scores[second] - scores[first]
        hue, saturation, _ = hsv(samples[index])
        # Keep potential mix-ups visible even if a single metric dominates.
        washed = 85 <= hue <= 165 and 0.07 < saturation < 0.32
        warm = 30 <= hue <= 47 and saturation > 0.45 and scores[first] > 8
        if margin < 7 or scores[first] > 26 or washed or warm:
            uncertain.append(index)
            if washed and first in "GW":
                second = "W" if first == "G" else "G"
            elif warm and first in "YO":
                second = "O" if first == "Y" else "Y"
            if index != 4 and (margin < 18 or washed or warm):
                alternatives[index] = second
    return {"colors": colors, "uncertain": uncertain, "alternatives": alternatives}


def preliminary_colors(samples):
    return classify(samples, REFERENCES)["colors"]


def calibrate(faces):
    # The same assignment works for a partial scan and for all six faces.
    # Missing colors retain their initial reference until their center appears.
    centers = [side[4] for side in faces.values()]
    costs = color_costs(centers, REFERENCES)
    orders = permutations(REFERENCES, len(centers))
    labels = min(orders, key=lambda order: sum(row[key] for row, key in zip(costs, order)))
    profile = {**REFERENCES, **dict(zip(labels, centers))}
    result = {}
    for (name, samples), label, scores in zip(faces.items(), labels, costs):
        side = classify(samples, profile)
        side["colors"][4] = label
        if label != min(scores, key=scores.get) and 4 not in side["uncertain"]:
            side["uncertain"].append(4)
        result[name] = side
    return result

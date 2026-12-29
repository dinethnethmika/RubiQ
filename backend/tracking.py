"""Find the visible 3x3 face and map each sticker to the same place on every frame."""

import cv2
import numpy as np


# Coordinates in units of one sticker. Keep the top row at the top of the preview.
CORNERS = np.float32([[0, 0], [3, 0], [3, 3], [0, 3]])
GRID = np.float32([[x, y] for y in range(4) for x in range(4)])


def plausible(quad, size):
    if quad.min() < -2 or quad.max() > size + 2:
        return False
    edges = np.roll(quad, -1, axis=0) - quad
    lengths = np.linalg.norm(edges, axis=1)
    if lengths.min() < 0.27 * size or lengths.min() < lengths.max() * 0.65:
        return False
    # Reject side views, diamond orientations and folds across the image.
    direction = np.array([edges[0, 0], edges[1, 1], -edges[2, 0], -edges[3, 1]])
    if np.any(direction < lengths * 0.78):
        return False
    unit = edges / lengths[:, None]
    return np.all(np.abs((unit * np.roll(unit, 1, axis=0)).sum(axis=1)) < 0.45)


def sticker_grid(stickers, size):
    # Use several independent sticker centers when fingers break the outer contour.
    # Each square supplies a rough scale and the two local directions of the grid.
    if len(stickers) < 6:
        return None
    centers = np.float32([rect[0] for rect in stickers])
    widths = np.float32([max(rect[1]) for rect in stickers])
    best, best_score = None, 0
    for origin, (width, height), angle in stickers:
        theta = np.radians(angle)
        basis = np.array([[np.cos(theta), np.sin(theta)],
                          [-np.sin(theta), np.cos(theta)]])
        if abs(basis[0, 0]) < abs(basis[0, 1]):
            basis = basis[::-1]
            width, height = height, width
        basis *= np.sign(basis.diagonal())[:, None]
        # Sticker contours stop just inside the dark plastic seams.
        spacing = np.array([width, height]) * 1.15
        coords = (centers - origin) @ basis.T / spacing
        cells = np.rint(coords)
        close = np.max(np.abs(coords - cells), axis=1) < 0.32
        similar = np.abs(widths / max(width, height) - 1) < 0.35
        valid = close & similar & (np.max(np.abs(cells), axis=1) <= 2)
        if valid.sum() < 6:
            continue
        indices = cells[valid]
        if not np.all(np.ptp(indices, axis=0) == 2):
            continue
        locations = np.float32(indices - indices.min(axis=0) + 0.5)
        transform, inliers = cv2.findHomography(locations, centers[valid], cv2.RANSAC,
                                                0.10 * max(width, height))
        if transform is None or inliers.sum() < 6:
            continue
        quad = cv2.perspectiveTransform(CORNERS[None], transform)[0]
        if not plausible(quad, size):
            continue
        score = inliers.sum() + cv2.contourArea(quad) / size**2
        if score > best_score:
            best, best_score = quad, score
            if inliers.sum() == 9:
                break
    return best


def candidates(frame):
    size = frame.shape[0]
    blurred = cv2.GaussianBlur(frame, (5, 5), 1.2)
    # Retry with stronger edges when fine plastic texture breaks the outlines.
    # The caller stops as soon as a candidate passes grid and sample checks.
    for low, high in ((22, 58), (40, 105)):
        yield from find_grids(cv2.Canny(blurred, low, high), size)


def find_grids(edges, size):
    edges = cv2.dilate(edges, np.ones((3, 3), np.uint8))
    contours, _ = cv2.findContours(edges, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    stickers = []
    outlines = []
    for contour in sorted(contours, key=cv2.contourArea, reverse=True):
        area = cv2.contourArea(contour)
        if area < 0.003 * size**2:
            break
        if area > 0.075 * size**2:
            polygon = cv2.approxPolyDP(contour, 0.025 * cv2.arcLength(contour, True), True)
            if len(polygon) == 4 and cv2.isContourConvex(polygon):
                quad = cv2.convexHull(polygon, clockwise=False).reshape(4, 2).astype(np.float32)
                quad = np.roll(quad, -np.argmin(quad.sum(axis=1)), axis=0)
                if plausible(quad, size):
                    outlines.append(quad)
        if area > 0.115 * size**2 or len(stickers) >= 30:
            continue
        rect = cv2.minAreaRect(contour)
        (x, y), (w, h), _ = rect
        if min(w, h) < 0.62 * max(w, h) or area < 0.67 * w * h:
            continue
        if any(np.hypot(x - center[0], y - center[1]) < 0.28 * min(w, h)
               for center, _, _ in stickers):
            continue
        stickers.append(rect)

    grid = sticker_grid(stickers, size)
    if grid is not None:
        yield grid
    yield from outlines[:5]


def straighten(frame, quad, output_size):
    transform = cv2.getPerspectiveTransform(quad, CORNERS * (output_size / 3))
    return cv2.warpPerspective(frame, transform, (output_size, output_size))


def overlay(quad, size):
    # Project the grid back to the square video in normalized coordinates.
    transform = cv2.getPerspectiveTransform(CORNERS, quad / size)
    return cv2.perspectiveTransform(GRID[None], transform)[0].round(5).tolist()

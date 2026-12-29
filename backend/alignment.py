"""Recover the positions and rotations of six independently photographed faces."""

from collections import Counter
from itertools import permutations

from rubik_solver.FaceCube import FaceCube

import solver


# FaceCube numbers sticker positions in this order. Each edge or corner can
# be checked as soon as its last face has been placed.
POSITIONS = ("Top", "Right", "Front", "Bottom", "Left", "Back")
PIECES = FaceCube.edgeFacelet + FaceCube.cornerFacelet
COMPLETED = [[piece for piece in PIECES if max(piece) // 9 == face] for face in range(6)]
CLOCKWISE = (6, 3, 0, 7, 4, 1, 8, 5, 2)


def rotations(colors):
    # A symmetric face can have multiple rotations with the same stickers.
    grid = "".join(colors)
    seen = {}
    for turns in range(4):
        seen.setdefault(grid, turns)
        grid = "".join(grid[i] for i in CLOCKWISE)
    return seen


def center_orders():
    # Remove whole-cube rotations by holding white in front and one fixed
    # adjacent center on top. Test all color schemes, including unusual ones.
    for back in "YORBG":
        top = "G" if back != "G" else "B"
        others = [c for c in "OBRYG" if c not in (top, back)]
        for right, bottom, left in permutations(others):
            yield top, right, "W", bottom, left, back


def piece_table(centers):
    table = {}
    for number, piece in enumerate(PIECES):
        colors = "".join(centers[i // 9] for i in piece)
        # Edges can flip and corners can twist, but corners cannot mirror.
        for i in range(len(colors)):
            table[colors[i:] + colors[:i]] = number
    return table


SCHEMES = [(order, piece_table(order)) for order in center_orders()]


def placements(options, table, flat="", used=frozenset()):
    depth = len(flat) // 9
    for grid in options[depth]:
        stickers = flat + grid
        added = set()
        for piece in COMPLETED[depth]:
            number = table.get("".join(stickers[i] for i in piece))
            if number is None or number in used or number in added:
                break
            added.add(number)
        else:
            if depth == 5:
                yield [stickers[i:i + 9] for i in range(0, 54, 9)]
            else:
                yield from placements(options, table, stickers, used | added)


def layouts(faces):
    """Yield maps from solver positions to the source photo and clockwise turns."""
    if set(faces) != set(POSITIONS) or any(len(side) != 9 for side in faces.values()):
        return
    sources = {side[4]: name for name, side in faces.items()}
    if set(sources) != set("WROYGB"):
        return
    # Every color occurs exactly four times on edges and four times on corners.
    for indices in ((1, 3, 5, 7), (0, 2, 6, 8)):
        if Counter(side[i] for side in faces.values() for i in indices) != Counter("WROYGB" * 4):
            return

    variants = {color: rotations(faces[name]) for color, name in sources.items()}
    for centers, table in SCHEMES:
        options = [variants[c] for c in centers]
        for grids in placements(options, table):
            try:
                # The existing validator also checks parity, twists and flips.
                cube = solver.build_cube_string(dict(zip(POSITIONS, grids)))
            except ValueError:
                continue
            yield {name: {"source": sources[grid[4]], "turns": opts[grid]}
                   for name, grid, opts in zip(POSITIONS, grids, options)}
            if cube == solver.SOLVED:
                # All-solid faces need no moves, whatever the center scheme.
                return

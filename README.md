<h1 align="center">
  <img src="frontend/public/favicon.svg" width="32" height="32" alt="" />
  RubiQ
</h1>

<p align="center"><strong>Think less. Solve smarter.</strong></p>

<p align="center">
  Scan a scrambled 3×3 Rubik’s Cube with your webcam, check the colors, and follow each turn in 3D.<br />
  You can show the faces in any order and solve the cube without learning move notation.
</p>

<p align="center">
  <a href="#run-locally">Run locally</a> ·
  <a href="#deploy-on-render">Deploy on Render</a> ·
  <a href="#solve-your-first-cube">Scan and solve</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#troubleshooting">Troubleshooting</a>
</p>

![RubiQ highlights the top layer and points left for the first quarter turn. The guide shows which center colors to hold in front and on top.](docs/screenshots/guide.png)

## Solve your first cube

| Scan | Review | Preview |
| :---: | :---: | :---: |
| [![The scanner tracks a tilted face with four faces already saved](docs/screenshots/scan.png)](docs/screenshots/scan.png) | [![Six aligned faces and a side-by-side comparison of the captured face and detected colors](docs/screenshots/review.png)](docs/screenshots/review.png) | [![The 3D solution preview shows the move count and all six faces during playback](docs/screenshots/preview.png)](docs/screenshots/preview.png) |

*These screenshots show one example solve using a simulated camera. The move count depends on the scramble.*

1. **Scan all six faces.** Select **Scan & Solve Cube** and allow camera access. Keep all nine stickers visible until RubiQ saves the face. Rotate the whole cube between captures without twisting any layers.
2. **Check the colors.** Compare each grid with its photo, especially stickers marked **?**. Tap a sticker to correct it or choose **Rescan face**. If RubiQ finds several possible orientations, select the one that matches your cube.
3. **Watch the preview.** Select **Confirm & solve**. Leave your cube as it is while the animation plays. The guide returns to your starting position for move one.
4. **Follow the arrows.** Match the front and top center colors shown above the cube. Select **Show move**, copy the turn, then choose **Next**. **Replay** repeats the animation. **Back** steps back on screen, so undo the physical turn too if you already made it.

## Run locally

Use a webcam and a 3×3 cube with white, yellow, red, orange, blue, and green faces.
The commands below were tested on Windows with PowerShell, Git, Python 3.13, and Node.js 24 with npm. For macOS or Linux, expand the alternate commands below.

```powershell
git clone https://github.com/dinethnethmika/RubiQ.git
cd RubiQ
```

Open two terminals in the cloned **RubiQ** folder. Keep both running while you use the app.

### Terminal 1 · Python backend

```powershell
cd backend
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pip install --no-deps rubik-solver==0.2.0
.\.venv\Scripts\python.exe main.py
```

The [backend health check](http://127.0.0.1:8000/) should show `Backend is online`. The [interactive API docs](http://127.0.0.1:8000/docs) list the scan, review, validation, and solve endpoints.

> [!NOTE]
> `rubik-solver` 0.2.0 declares a dependency on `future==0.16.0`. The tested Python 3.13 setup uses `future==1.0.0` instead. Installing the solver separately with `--no-deps` keeps that version in place. `pip check` will report this known mismatch.

### Terminal 2 · React frontend

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open the local URL printed by Vite, usually [http://localhost:5173](http://localhost:5173). Vite forwards `/api` requests to the Python server on port `8000`.

<details>
<summary>macOS and Linux commands</summary>

From the repository root, start the backend in one terminal.

```bash
cd backend
python3.13 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m pip install --no-deps rubik-solver==0.2.0
.venv/bin/python main.py
```

Start the frontend in a second terminal from the repository root.

```bash
cd frontend
npm ci
npm run dev
```

</details>

For later sessions, run only the last command in each terminal from its respective folder.

## Deploy on Render

[Deploy RubiQ to Render](https://render.com/deploy?repo=https://github.com/dinethnethmika/RubiQ) using the included [configuration](render.yaml). Sign in, confirm the single web service uses the **Free** plan, then deploy. The service builds the React app and serves it alongside the Python API at one HTTPS address.

When the service is live, open its HTTPS link on your phone or laptop and allow camera access. Visit `/api/health` on the same address to check the backend.

- **Camera privacy** · While scanning, your browser sends frames to the hosted server over HTTPS. RubiQ processes them in memory and does not save them to disk. Run locally to keep those frames on your computer.
- **First visit** · [Render’s free service](https://render.com/docs/free) sleeps after 15 minutes of inactivity. Opening it again can take about a minute. Monthly usage limits apply.
- **Updates** · Automatic deploys are off. Use **Manual Deploy** in Render to publish new commits.

## How it works

| Stage | Implementation |
| --- | --- |
| [Face tracking](backend/tracking.py) | OpenCV locates the sticker grid and corrects perspective. The [React scanner](frontend/src/pages/FaceCapture.jsx) waits for seven consistent readings within ten frames before saving a face. |
| [Color calibration](backend/scanner.py) | NumPy and OpenCV use the six center stickers as color references for the current lighting. RubiQ flags uncertain readings for review. |
| [Cube validation](backend/alignment.py) | The backend tries face positions and rotations, checking that the edges and corners can form a physically possible cube. |
| [Solution](backend/solver.py) | The [FastAPI backend](backend/main.py) uses the Kociemba two-phase algorithm through `rubik-solver`. The [frontend](frontend/src/pages/solution.js) checks that the moves solve the reviewed cube before playback. |
| [3D guide](frontend/src/pages/SolutionGuide.jsx) | React and Tailwind CSS present the instructions. A [Canvas renderer](frontend/src/pages/drawCube.js) rotates each layer, and the six face previews follow the same cube state. |

With this local setup, the browser sends **camera frames** to the Python server on your computer. RubiQ keeps the captured images in memory for review and does not write them to disk.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| Camera unavailable | Use the HTTPS link or localhost, allow camera access for the site, close other apps using the camera, then select **Try again**. |
| A face won’t capture | Use even light, tilt the cube slightly to remove glare, and keep all nine stickers in view. Wait for the capture confirmation. |
| The scan won’t validate | Check that each center is different and each color appears nine times. Compare the grids with the photos. If you twisted a layer between captures, start a new scan. |
| The frontend can’t reach the solver | Open the [health check](http://127.0.0.1:8000/). If it fails, check the Python terminal and confirm the backend is running on port `8000`. |

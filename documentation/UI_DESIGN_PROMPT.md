# UI Design Prompt — SPYDER

Paste everything below the line into Claude Design and attach the logo (`documentation/assets/spyder-logo.png`).

---

Design a complete, high-fidelity desktop web app UI for **SPYDER**, tagline **"SEE. IDENTIFY. INVESTIGATE."**

SPYDER watches camera feeds and recorded videos and looks for a person using **just one photo** of them. When it sees someone who looks like that person, it pops up an alert so a human operator can check it. It's a university capstone project that will be demoed live to a panel, so it should feel like the command centre of a superhero film, while always being honest that a match is only a *possible* match.

## Brand (match the attached logo)

The logo is a dark, angular spider whose body is a camera lens inside a red targeting reticle. Below it, the "SPYDER" wordmark is set in wide geometric silver letters with the **Y** in red, over a soft white glow. The look is mostly black and dark grey with thin, sharp red edges.

**Colours (sampled from the logo):**

| Name | Hex | Where it is in the logo | Use in the UI |
|---|---|---|---|
| Void | `#020307` | background | app background |
| Void raised | `#0A0B10` | — | sidebar, page sections |
| Graphite 900 | `#181820` | darkest spider facets | panels |
| Graphite 800 | `#202028` | spider body | cards, video tiles |
| Graphite 700 | `#282830` | spider body | hover, input fields |
| Graphite 600 | `#383840` | leg highlights | borders, dividers |
| Signal red | `#FA0A1A` | red "Y", leg edges, reticle | brand accent, reticle, active nav, focus |
| Signal red glow | `#FA0A1A` at 45% opacity | glow around the legs | soft outer glows |
| Signal red deep | `#B00012` | — | pressed states |
| Silver | `#D0D0E0` | "SPYDER" letters | main text, headings |
| Silver glow | `#D0D0E0` at 35% opacity | glow behind the wordmark | heading and wordmark glow |
| Silver muted | `#8A8A98` | — | secondary text, labels |
| Lens white | `#FBF5F5` | lens highlight | tiny highlights only |

**Status colours** (kept distinct from the brand red):
- Possible match, not yet checked: **amber** `#F5A524`
- Confirmed by the operator: **green** `#22C55E`
- Rejected / no match: **cool grey** `#6B7280`
- Camera offline or error: red, always shown with an icon and a text label

**Style:**
- **Typography:** a wide geometric display face for headings in the wordmark's style (e.g. Orbitron, Michroma or Audiowide), a monospace face for numbers, IDs and times (e.g. JetBrains Mono), and Inter for body text.
- **Shapes:** angular panels with cut corners, thin metallic borders, corner brackets, and thin "spider-leg" lines connecting related panels. Section labels look like `// SUBJECT PROFILE`.
- **Texture:** subtle web-line or hex patterns and faint scanlines on the background.
- **Motion:** a boot sequence where the spider's legs extend and the lens opens, a reticle that locks onto faces, a scan line, web lines that draw from an alert to the camera that caught it, and numbers that count up. Include a calm reduced-motion version.
- **Readability:** strong text contrast on the dark background, and status is never shown by colour alone.

## Honesty rules (must show in the design)

1. People in the system are **"subjects"**. A match always reads **"CANDIDATE MATCH — UNVERIFIED"** until an operator confirms it. Never use words like "criminal", "suspect", "identified" or "guilty".
2. Every match shows **how similar** the face is, the **match threshold** it passed, **how clear the face was**, and which camera and what time.
3. **"NO MATCH FOUND"** is a designed result in its own right, not an empty page.
4. Descriptions like "dark jacket — 82%" always show how sure the system is, and appear only on candidate matches.
5. A small footer is always visible: *"SPYDER produces investigative leads only. All candidates require human verification."*

## Screens

### 1. Boot and sign-in
The logo animates in (the legs extend, the lens opens, the reticle locks on). Then system checks tick through: `FACE DETECTOR ONLINE`, `RECOGNITION MODEL READY`, `CAMERAS 2 / 2`, `WATCHLIST 7 SUBJECTS`. Then an operator ID field. Operators must sign in because every action is logged.

### 2. Command Centre (home)
- **Camera wall:** 1–4 video tiles. A tile can show a recorded video playing as if live (badge: REPLAY), the laptop camera (badge: LIVE), and later phone or CCTV cameras. Each tile has a name (`CAM-01 · Corridor`) and a small faces-seen counter. Each face in view gets a thin silver box with a small ID. Faces that are too blurry or small to judge are dimmed with a `LOW QUALITY` tag.
- **Quick scan (key feature):** a prominent **"DROP PHOTO TO SCAN"** area, always available while the cameras run. When the operator drops in a photo:
  1. The face is found, and a "photo quality" rating is shown.
  2. SPYDER starts watching all live cameras for this person **from now on**, shown by a **"LIVE WATCH ARMED"** badge.
  3. An optional follow-up, **"Also scan recorded videos…"**, opens a picker of saved recordings. Picking some starts a scan with a progress display, ending in candidate matches or NO MATCH FOUND.
  4. The operator can **"Save as subject"** (add them to the watchlist) or **"Discard"**.
- **Status bar:** recognition model, match threshold, target false-alarm rate (e.g. "1 in 100"), faces processed and system load.
- **Activity feed:** a scrolling monospace log (`20:41:07 · CAM-01 · face #118 · no match`).
- **Watchlist strip:** round subject avatars with a status ring (watching / recently seen).
- **Alert stack:** unchecked alerts stacked in a corner.

### 3. Candidate match alert (the hero moment)
- An amber pulsing frame, with web lines drawing from the alert to the camera tile that caught it. The title reads `⚠ CANDIDATE MATCH — UNVERIFIED`.
- **Side by side:** the subject's photo next to the best face captured from the camera, with a red reticle locking onto the captured face. Below them is the full camera frame with the person boxed.
- **Similarity gauge:** an arc meter with the threshold marked on it and a label: `STRONG` / `MODERATE` / `NEAR THRESHOLD`.
- **Evidence:** face clarity, camera, time, and how long the person was in view. There is one alert per person per appearance, and it updates as a clearer face is captured.
- **Appearance:** chips such as "backpack · 77%" and "glasses · 64%" with small confidence bars.
- **Subject card:** name, alias, subject ID, who added them and when, notes and tags.
- **Actions:** **hold to CONFIRM**, **REJECT**, **ESCALATE** and **VIEW SIGHTING**, each with an optional note.

### 4. Watchlist
A grid of subject cards with photo, name, ID, tags, last seen and number of alerts, plus search and filters. A profile page holds the photo(s), an alert history timeline, and confirmed vs rejected sightings.

### 5. Add subject
A step-by-step flow:
1. Upload **one photo** (the default). An optional "add more photos" toggle is marked *experimental*.
2. The face is found and outlined, with five small landmark dots and a photo quality rating (with a warning if it's poor).
3. A short animation: the photo fans out into several variations (tilted, darker, blurrier, smaller) that merge into one glowing point at the spider's lens. This visualises SPYDER learning the face from one photo.
4. Profile details: name, alias, notes and tags.
5. A **"SUBJECT ARMED"** confirmation.

### 6. Search recordings
Pick a subject (or drop a photo), then choose recorded videos. A new video shows a processing display with progress, faces found, faces too unclear to use, and time remaining. Results are a **ranked list of sightings**, each with a thumbnail, similarity, clarity, time and camera, plus a **video timeline** with markers where candidates appear. The **NO MATCH FOUND** result shows the closest similarity found vs the threshold and how many faces were checked.

### 7. Cameras
Add a camera or video: a recorded video file (plays as REPLAY), the laptop camera, or a network camera such as an Android phone or CCTV (shown as "coming soon"). Each shows its connection status, resolution and a reconnect button.

### 8. Settings and calibration
- Choose the recognition model (three options: ArcFace, SFace, AdaFace).
- Choose a target false-alarm rate (1 in 1,000 / 1 in 100 / 1 in 20). The match threshold that results is shown read-only.
- A slider for the minimum face quality.
- A simple chart showing how similar *strangers'* faces typically score, with the threshold drawn as a line. It explains why the threshold sits where it does.

### 9. Activity log
A read-only, filterable table of operator, time, action (add subject / quick scan / search / confirm / reject), subject and outcome. No edit or delete controls.

## Components

The app shell (left icon navigation plus a top status bar), HUD panel, corner-bracket frame, spider-leg connector line, camera tile, face reticle overlay, quick-scan drop area, similarity arc gauge with a threshold marker, quality pill, appearance chip, subject card, alert popup, toast, video timeline, activity line, hold-to-confirm button, stepper, plus empty, no-match, loading and boot states.

## Sample content for mockups

- **Subject:** SUB-0007 · "Test Subject A" · added by op.ankit on 18 Oct 2026, 14:02 · tags: demo, volunteer · note: "Consenting volunteer for evaluation."
- **Alert:** ALT-0142 · CAM-01 · Corridor · 20:41:12 · similarity 0.52 · threshold 0.36 · face clarity 71% · in view 4.6 s · backpack 77%, glasses 64% · unverified.
- **Quick scan:** armed at 20:44:03 on CAM-01 and LAPTOP-CAM. Recorded scan of "Lobby · 17 Oct": 12,380 faces checked, closest 0.31, below threshold 0.36, **no match found**.
- **Status bar:** model ArcFace · threshold 0.36 · false alarms 1 in 100 · 5 frames/s · watchlist 7.

## Format

- Desktop first at 1440×900, and must also work at 1280×800 (a MacBook Air).
- Put the colours, fonts, spacing and glow strengths in one shared style set.
- Use neutral silhouettes or clearly fake avatars. Use no real faces.

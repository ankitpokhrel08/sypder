# SPYDER, in plain words

## The problem

Imagine a child goes missing in a busy city. The family has one photo. There are hundreds of security cameras around the area, and hours and hours of footage. Today, someone has to sit and watch all of it, frame by frame, hoping to spot one face in a crowd. It is slow, tiring, and easy to miss.

And security cameras are not like phone cameras. They hang high up, far away, often at night. A face in that footage might be only a few pixels wide: blurry, grainy, badly lit.

## What SPYDER does

SPYDER is a computer program that does that watching for you.

1. **Give it one photo** of the person you are looking for. Just one. No need for dozens of pictures or days of "training".
2. **Point it at cameras.** It can watch a laptop webcam, a phone, or real CCTV cameras live. It can also search through recorded videos.
3. **It tells you when it thinks it found them.** It shows the face it saw, the camera, the time, and how confident it is.
4. **A person always makes the final call.** SPYDER never says "this is definitely them". It says "you should look at this", and a human checks it. It gives a lead, not a verdict.

## Why it is impressive

**It works from a single photo.** Most systems need many images of a person or must be retrained for every new face. SPYDER needs one picture, and the person can be added in seconds.

**It reads faces that a human would struggle to see.** We tested it on a well-known research collection of real surveillance footage. From one mugshot per person:

- At 1 metre and 2.6 metres from the camera, it picked the right person out of 130 people **100% of the time**.
- At 4.2 metres, where the face is only about a dozen pixels between the eyes, it still got it right **about 9 times out of 10**.
- Even on **night-time infrared** footage, it was right about **3 times out of 4**.

**It handles bad pictures.** We made test photos deliberately worse: tiny, blurry, noisy, heavily compressed, or very dark. On a standard face test of 6,000 pairs, it stayed above **99% correct** in every case.

**It is fast.** It can search through recorded video about **7 times faster than real time**, so an hour of footage takes under 10 minutes. It can compare a face against **over 240,000 faces in about one hundredth of a second**.

**It works on real cameras, not just in the lab.** We connected it to a real CCTV camera. When an enrolled person walked past, SPYDER recognised them live, followed them for about 15 seconds, and raised exactly one alert with the evidence saved.

**It runs on an ordinary laptop.** All of this runs on a MacBook Air. No server room or expensive cloud service is needed, and the footage never has to leave the machine.

## Built to be responsible

Face recognition is powerful, so we built SPYDER with care:

- **A human decides.** Every match is only a suggestion until a person confirms it.
- **It is honest about uncertainty.** It shows how confident it is, and we tuned it so that false alarms stay rare and measurable.
- **It doesn't hoard footage.** It does not record raw live video. It keeps only the evidence for an alert (the best face picture and one frame), and old evidence is deleted automatically.
- **Everything is logged.** Every action goes into a record that can't be edited, so its use can be reviewed later.
- **Consent first.** The volunteers who helped us test agreed to take part, and their data stays on the computer where it was collected.

## Where it could help

- Finding **missing people**, especially children and older people with dementia, in hours instead of days.
- Helping investigators **go through hours of recorded footage** quickly.
- Spotting a **known person of concern** at an entrance, with a human confirming before anyone acts.

## In one sentence

Give SPYDER one photo, and it watches the cameras for you, finding a face in blurry, distant, low-light footage that a person could easily miss, and then hands the final decision back to a human.

---

*SPYDER is the Samsung Innovation Campus AI capstone project at Pulchowk Campus, by Aman Dhaubanjar, Ankit Pokhrel and Ayush Kumar Jha. For the technical details, see the [README](../README.md) and the reports in this folder.*

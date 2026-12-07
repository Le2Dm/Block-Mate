Google MediaPipe Tasks Vision 1.2.3
Source: https://www.npmjs.com/package/@mediapipe/tasks-vision
License: Apache-2.0
HandLandmarker model: https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
Model performs hand landmark detection only, not LEGO/block identification.

Gesture Recognizer model (Google MediaPipe, float16 version 1):
https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task
Runs in the same on-device worker; falls back to Hand Landmarker if initialization fails.

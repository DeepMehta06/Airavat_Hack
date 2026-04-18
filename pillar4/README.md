# Pillar 4: DFU 4-Class Pipeline (Prompt-Driven Build Plan)

This README converts your full prompt set into an exact implementation workflow.

Important: this is a planning/execution guide only.
- It does not implement code.
- It does not run training.
- It does not add extra features.

---

## 1) Non-Negotiable Rules

Apply these rules to every generated file:

1. Use only PyTorch, torchvision, OpenCV, PIL for ML/data/image processing modules.
2. Do not assume dataset structure beyond what is specified.
3. Do not add extra features (no infection detection, no tracking, no unrelated tasks).
4. Keep outputs strictly aligned with 4-class DFU classification.
5. Keep confidence values between 0 and 1.
6. Write modular, production-ready code.
7. Do not include unnecessary abstractions.

Note for API step:
- FastAPI is explicitly required for Step 7, so the API module can import FastAPI.
- Keep model/data/image logic restricted to the libraries above.

---

## 2) Current Project Context (Already Present)

Inside pillar4:
- data/train/
- data/valid/
- data/test/
- each split has 4 class folders:
  - Grade 1/
  - Grade 2/
  - Grade 3/
  - Grade 4/

Target output classes remain indices 0-3.
Class folder names are mapped consistently to index order.

---

## 3) Create This File Layout

Create these files in pillar4 (no code yet, this is the target structure):

- dataset.py
- image_quality.py
- model.py
- train.py
- evaluate.py
- inference.py
- api.py
- node_integration_note.md
- validate_pipeline.py
- outputs/models/  (directory)

Optional:
- sample_images/good.jpg
- sample_images/blurry.jpg
- sample_images/dark.jpg

---

## 4) Prompt Execution Protocol (Important)

Use this protocol for every step:

1. Open/create the target file for the step.
2. Paste the Step prompt exactly (or the refined version below) in Copilot Chat.
3. Ask Copilot to generate code for that file only.
4. Do not ask Copilot to run commands.
5. Do not ask Copilot to create extra features.
6. Verify acceptance checklist before moving to next step.

Recommended instruction prefix for every step:

"Generate code only for this file. Do not execute anything. Do not add features outside DFU 4-class classification."

---

## 5) Step-by-Step Plan

## Step 0: Global Instruction

Before any code generation, paste your global instruction once in Copilot Chat.

Success criteria:
- Copilot responses stay within scope.
- No unrelated features are introduced.

---

## Step 1: Dataset Loader (dataset.py)

Use your Dataset Loader prompt.

Required behavior:
- Load from root with train/valid/test.
- PIL image loading.
- Resize to 224x224.
- ImageNet normalization:
  - mean=[0.485, 0.456, 0.406]
  - std=[0.229, 0.224, 0.225]
- Return (image_tensor, label_index).
- Consistent class-to-index mapping.
- Print class_to_idx during initialization.
- Safely skip corrupted images.
- No training logic.

Acceptance checklist:
- Mapping is deterministic.
- Exactly 4 labels are supported (0-3).
- Corrupted files do not crash loading.

---

## Step 2: Image Quality Module (image_quality.py)

Use your Image Quality Check prompt.

Implement checks using OpenCV:
- Blur: variance of Laplacian.
- Brightness: grayscale mean.
- Contrast: grayscale standard deviation.

Return format:

{
  "is_blurry": bool,
  "is_dark": bool,
  "is_low_contrast": bool,
  "valid": bool
}

Requirements:
- Input is numpy array.
- Thresholds are configurable constants.
- valid = false if any check fails.
- No ML model usage.

Acceptance checklist:
- All four keys exist.
- All values are booleans.
- Threshold constants are easy to tune.

---

## Step 3: Model Definition (model.py)

Use your Model prompt.

Requirements:
- MobileNetV2 pretrained on ImageNet.
- Replace final classifier to output 4 classes.
- Freeze backbone initially.
- Provide utility to unfreeze last layers for fine-tuning.
- No training loop.

Acceptance checklist:
- Final output tensor has shape [batch_size, 4].
- Freeze/unfreeze helpers are explicit and testable.

---

## Step 4: Training Script (train.py)

Use your Training Pipeline prompt.

Requirements:
- Use dataset.py loader.
- CrossEntropyLoss.
- Adam optimizer.
- Configurable epochs.
- Track per epoch:
  - train_loss
  - validation_loss
  - validation_accuracy
- Early stopping on validation loss.
- Save best model to outputs/models/best_model.pth.
- Use GPU if available.
- Keep clean logs.

Acceptance checklist:
- Best model path exactly matches requirement.
- Early stopping works.
- Metrics print every epoch.

---

## Step 5: Evaluation Script (evaluate.py)

Use your Evaluation prompt.

Requirements:
- Load trained model.
- Run on test dataset.
- Compute:
  - accuracy
  - confusion matrix
  - per-class precision
  - per-class recall
- Print classification report.
- Assume classes 0-3.

Implementation constraint note:
- If avoiding external libs, compute precision/recall/report manually from confusion matrix.

Acceptance checklist:
- Output clearly includes all required metrics.
- Class IDs shown as 0,1,2,3.

---

## Step 6: Inference Pipeline (inference.py)

Use your Inference Pipeline prompt.

Flow:
1. Load trained model.
2. Load image from file path.
3. Run image quality check first.
4. If invalid, return:

{
  "valid": false,
  "message": "RETAKE IMAGE",
  "quality": {...}
}

5. If valid:
- Preprocess exactly like training.
- Run inference.
- Apply softmax.
- Return:

{
  "grade": int,
  "confidence": float,
  "quality": {...},
  "valid": true
}

Acceptance checklist:
- confidence in [0, 1].
- grade in {0,1,2,3}.
- preprocessing exactly matches dataset transform.

---

## Step 7: FastAPI Service (api.py)

Use your FastAPI Backend prompt.

Requirements:
- Endpoint: POST /dfu/analyze
- Accept image upload.
- Convert upload to numpy array.
- Run quality check first.
- If invalid: return valid=false + quality details.
- If valid: run inference and return:

{
  "grade": int,
  "confidence": float,
  "quality": {...},
  "valid": true
}

- Load model once at startup.
- Keep modular and production-ready.

Acceptance checklist:
- Model is not reloaded per request.
- Response schema stays consistent across valid/invalid paths.

---

## Step 8: Node Integration Note (node_integration_note.md)

Use your Integration Note prompt.

Requirements:
- Explain calling FastAPI from Node.js using fetch or axios.
- Send image as multipart/form-data.
- Receive JSON response.
- Pass result into existing decision engine.
- Do not modify frontend yet.

Acceptance checklist:
- Includes request example and response handling.
- Mentions confidence and grade mapping to decision engine input.

---

## Step 9: Validation Script (validate_pipeline.py)

Use your Validation prompt.

Requirements:
- Test with:
  - 1 good image
  - 1 blurry image
  - 1 dark image
- Print outputs clearly.
- Verify:
  - quality gate works
  - valid flag behavior
  - model outputs reasonable class

Acceptance checklist:
- Invalid quality images produce RETAKE IMAGE path.
- Good image runs full inference path.

---

## 6) Run Order (After Code Is Generated)

Execute only after all files are generated and reviewed.

1. Train model:
   python train.py

2. Evaluate model:
   python evaluate.py

3. Validate pipeline:
   python validate_pipeline.py

4. Run API:
   uvicorn api:app --host 0.0.0.0 --port 8000

---

## 7) Definition of Done

Pillar 4 is complete when all conditions are true:

1. Dataset loader works on pillar4/data and prints deterministic class mapping.
2. Quality checks reject blurry/dark/low-contrast images correctly.
3. Model outputs 4 classes only.
4. Training saves best model to outputs/models/best_model.pth.
5. Evaluation prints required metrics and report.
6. Inference returns strict JSON schema with confidence in [0,1].
7. FastAPI endpoint responds correctly for valid and invalid image quality.
8. Validation script demonstrates all three test cases.
9. No extra features beyond 4-class DFU classification were added.

---

## 8) Prompt Discipline Notes

To avoid scope creep, add this line in each prompt call:

"Do not add additional medical tasks, tracking, segmentation, or infection detection. Implement only the exact requirement in this file."

And add this line to prevent execution side effects:

"Generate code only. Do not run commands or simulate outputs."

# Node.js to FastAPI Integration Note

Use either fetch or axios from Node.js to call POST /dfu/analyze with multipart/form-data.

## Option A: fetch (Node 18+)

```js
import fs from "node:fs";

export async function analyzeDfuImageWithFetch(imagePath) {
  const form = new FormData();
  form.append("image", new Blob([fs.readFileSync(imagePath)]), "image.jpg");

  const response = await fetch("http://127.0.0.1:8000/dfu/analyze", {
    method: "POST",
    body: form,
  });

  if (!response.ok) {
    throw new Error(`FastAPI request failed with status ${response.status}`);
  }

  return await response.json();
}
```

## Option B: axios

```js
import fs from "node:fs";
import axios from "axios";
import FormData from "form-data";

export async function analyzeDfuImageWithAxios(imagePath) {
  const form = new FormData();
  form.append("image", fs.createReadStream(imagePath));

  const response = await axios.post("http://127.0.0.1:8000/dfu/analyze", form, {
    headers: form.getHeaders(),
  });

  return response.data;
}
```

## Response Handling

Expected FastAPI response:

```json
{
  "grade": 0,
  "confidence": 0.92,
  "quality": {
    "is_blurry": false,
    "is_dark": false,
    "is_low_contrast": false,
    "valid": true
  },
  "valid": true
}
```

Invalid-quality example:

```json
{
  "valid": false,
  "quality": {
    "is_blurry": true,
    "is_dark": false,
    "is_low_contrast": false,
    "valid": false
  }
}
```

## Pass Result to Existing Decision Engine

```js
export async function processDfuForDecisionEngine(imagePath, decisionEngineInput) {
  const dfuResult = await analyzeDfuImageWithFetch(imagePath);

  return {
    ...decisionEngineInput,
    dfu: {
      valid: Boolean(dfuResult.valid),
      grade: dfuResult.valid ? Number(dfuResult.grade) : null,
      confidence: dfuResult.valid ? Number(dfuResult.confidence) : null,
      quality: dfuResult.quality,
    },
  };
}
```

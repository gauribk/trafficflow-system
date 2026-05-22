from flask import Flask, request, jsonify
from flask_cors import CORS
from ultralytics import YOLO
from PIL import Image
import io
import base64
import os

app = Flask(__name__)
CORS(app)  # allow React frontend to call this API

# load model once when server starts
model_path = os.path.join(os.path.dirname(__file__), 'best.pt')
model = YOLO(model_path)

# confidence threshold - detections below this are ignored
CONFIDENCE_THRESHOLD = 0.45

@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({ 'status': 'ok', 'model': 'loaded' })

@app.route('/api/detect', methods=['POST'])
def detect():
    # check if image was sent
    if 'image' not in request.files:
        return jsonify({ 'error': 'No image uploaded' }), 400

    file = request.files['image']
    if file.filename == '':
        return jsonify({ 'error': 'Empty file' }), 400

    try:
        # read image
        img_bytes = file.read()
        img = Image.open(io.BytesIO(img_bytes)).convert('RGB')

        # run yolov8 detection
        results = model(img, conf=CONFIDENCE_THRESHOLD)

        detections = []
        violation_found = False

        for result in results:
            for box in result.boxes:
                class_id = int(box.cls[0])
                class_name = model.names[class_id]
                confidence = float(box.conf[0])
                x1, y1, x2, y2 = map(int, box.xyxy[0].tolist())

                detections.append({
                    'class': class_name,
                    'confidence': round(confidence * 100, 1),
                    'box': { 'x1': x1, 'y1': y1, 'x2': x2, 'y2': y2 }
                })

                # flag as violation if no_helmet detected
                if class_name == 'no_helmet':
                    violation_found = True

        # draw boxes on image and return it as base64
        annotated = results[0].plot()
        annotated_img = Image.fromarray(annotated)
        buffer = io.BytesIO()
        annotated_img.save(buffer, format='JPEG', quality=85)
        img_base64 = base64.b64encode(buffer.getvalue()).decode('utf-8')

        return jsonify({
            'violation': violation_found,
            'detections': detections,
            'annotated_image': f'data:image/jpeg;base64,{img_base64}',
            'total_detected': len(detections)
        })

    except Exception as e:
        print("Detection error:", e)
        return jsonify({ 'error': str(e) }), 500


if __name__ == '__main__':
    print("Starting TrafficFlow detection API...")
    print("Model loaded from:", model_path)
    app.run(host='0.0.0.0', port=5000, debug=True)
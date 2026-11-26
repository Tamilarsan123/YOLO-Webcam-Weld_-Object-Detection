import time
from ultralytics import YOLO
import cv2
 
model = YOLO("runs/detect/Yolo weld detection project/weld_yolo_training/weights/best.pt")          # or the full runs/... path
 
image = cv2.imread("datasets/train/images/weld-defect-work-was-carried-out-using-semi-automatic-arc-welding-mig-welding-weld-defect-work-was-carried-out-using-semi-242005547_jpeg_jpg.rf.5b80912213d03eaa20bd37dd076d2ff5.jpg")
 
start = time.time()
results = model(image)
end = time.time()
 
latency = end - start
print("Inference Time:", latency, "seconds")

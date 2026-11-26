(() => {
  const video = document.getElementById("webcamVideo");
  const canvas = document.getElementById("webcamCanvas");
  const stage = document.getElementById("webcamStage");
  const emptyState = document.getElementById("webcamEmpty");
  const message = document.getElementById("webcamMessage");
  const cameraSelect = document.getElementById("cameraSelect");
  const intervalSelect = document.getElementById("frameInterval");
  const startButton = document.getElementById("startWebcamButton");
  const stopButton = document.getElementById("stopWebcamButton");
  const captureButton = document.getElementById("captureImageButton");
  const downloadButton = document.getElementById("downloadDetectionButton");
  const liveTag = document.getElementById("webcamLiveTag");
  const context = canvas.getContext("2d");
  const captureCanvas = document.createElement("canvas");
  let stream = null;
  let running = false;
  let requestInFlight = false;
  let lastSnapshot = null;
  let frameTimer = null;
  let frameTimes = [];

  const setStatus = (text, success = false) => {
    if (!text) {
      window.hideMessage(message);
      return;
    }
    window.showMessage(message, text, success);
  };

  const updateCameras = async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cameras = devices.filter((device) => device.kind === "videoinput");
      const selected = cameraSelect.value;
      cameraSelect.replaceChildren();
      const defaultOption = document.createElement("option");
      defaultOption.value = "";
      defaultOption.textContent = "Default camera";
      cameraSelect.append(defaultOption);
      for (const camera of cameras) {
        const option = document.createElement("option");
        option.value = camera.deviceId;
        option.textContent = camera.label || `Camera ${cameraSelect.length}`;
        cameraSelect.append(option);
      }
      if (cameras.some((camera) => camera.deviceId === selected)) cameraSelect.value = selected;
    } catch {
      setStatus("The camera list is unavailable. The default camera can still be used.");
    }
  };

  const stopWebcam = () => {
    running = false;
    window.clearTimeout(frameTimer);
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      stream = null;
    }
    video.pause();
    video.srcObject = null;
    stage.classList.remove("running");
    liveTag.classList.add("hidden");
    startButton.classList.remove("hidden");
    stopButton.classList.add("hidden");
    captureButton.disabled = true;
    downloadButton.disabled = true;
    context.clearRect(0, 0, canvas.width, canvas.height);
    document.getElementById("webcamFps").textContent = "0";
    document.getElementById("webcamObjectCount").textContent = "0";
  };
  window.stopWebcam = stopWebcam;

  const startWebcam = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("Camera access is not available in this browser. Try a current desktop browser on localhost.");
      return;
    }
    setStatus("");
    startButton.disabled = true;
    try {
      const selectedCamera = cameraSelect.value;
      const videoConstraints = {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        ...(selectedCamera ? { deviceId: { exact: selectedCamera } } : {}),
      };
      stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
      video.srcObject = stream;
      await video.play();
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      stage.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
      captureCanvas.width = video.videoWidth;
      captureCanvas.height = video.videoHeight;
      stage.classList.add("running");
      liveTag.classList.remove("hidden");
      startButton.classList.add("hidden");
      stopButton.classList.remove("hidden");
      captureButton.disabled = false;
      running = true;
      frameTimes = [];
      await updateCameras();
      const activeTrack = stream.getVideoTracks()[0];
      activeTrack?.addEventListener("ended", () => {
        if (running) {
          stopWebcam();
          setStatus("The camera stream ended. Start the webcam to reconnect.");
        }
      });
      requestFrame();
    } catch (error) {
      stopWebcam();
      if (error.name === "NotAllowedError" || error.name === "SecurityError") {
        setStatus("Camera permission was denied. Allow camera access in your browser settings and try again.");
      } else if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
        setStatus("No camera was found. Connect a webcam or continue with image detection.");
      } else if (error.name === "NotReadableError" || error.name === "TrackStartError") {
        setStatus("The camera is already in use by another application.");
      } else {
        setStatus(error.message || "Could not start the webcam. Check the camera and browser permissions.");
      }
    } finally {
      startButton.disabled = false;
    }
  };

  const drawDetections = (detections, imageWidth, imageHeight) => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    const scaleX = canvas.width / imageWidth;
    const scaleY = canvas.height / imageHeight;
    context.lineWidth = Math.max(2, canvas.width / 640);
    context.font = `600 ${Math.max(13, canvas.width / 48)}px Segoe UI, sans-serif`;
    for (const detection of detections) {
      const [x1, y1, x2, y2] = detection.bbox;
      const left = x1 * scaleX;
      const top = y1 * scaleY;
      const width = (x2 - x1) * scaleX;
      const height = (y2 - y1) * scaleY;
      const label = `${detection.class_name} ${(detection.confidence * 100).toFixed(0)}%`;
      const labelHeight = Math.max(23, canvas.width / 32);
      const labelWidth = context.measureText(label).width + 14;
      context.strokeStyle = "#67d6a5";
      context.fillStyle = "#67d6a5";
      context.strokeRect(left, top, width, height);
      context.fillRect(left, Math.max(0, top - labelHeight), labelWidth, labelHeight);
      context.fillStyle = "#101722";
      context.fillText(label, left + 7, Math.max(16, top - 7));
    }
  };

  const processFrame = async () => {
    if (!running || requestInFlight || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    requestInFlight = true;
    try {
      const maxSide = 640;
      const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
      const frameWidth = Math.max(1, Math.round(video.videoWidth * scale));
      const frameHeight = Math.max(1, Math.round(video.videoHeight * scale));
      const frameCanvas = document.createElement("canvas");
      frameCanvas.width = frameWidth;
      frameCanvas.height = frameHeight;
      frameCanvas.getContext("2d").drawImage(video, 0, 0, frameWidth, frameHeight);
      const blob = await new Promise((resolve) => frameCanvas.toBlob(resolve, "image/jpeg", 0.82));
      if (!blob) throw new Error("Could not capture a camera frame.");
      const formData = new FormData();
      formData.append("frame", blob, "frame.jpg");
      const response = await fetch("/api/detect-frame", { method: "POST", body: formData });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Webcam detection failed.");
      if (!running) return;
      drawDetections(result.detections, result.image_width, result.image_height);
      document.getElementById("webcamObjectCount").textContent = String(result.total_objects);
      window.updateStats(result);
      window.renderDetections(result.detections);
      frameTimes.push(performance.now());
      if (frameTimes.length > 12) frameTimes.shift();
      if (frameTimes.length > 1) {
        const duration = frameTimes[frameTimes.length - 1] - frameTimes[0];
        document.getElementById("webcamFps").textContent =
          String(Math.round((frameTimes.length - 1) * 1000 / duration));
      }
      setStatus("");
    } catch (error) {
      if (running) setStatus(error.message || "Cannot reach the detection server.");
    } finally {
      requestInFlight = false;
      if (running) frameTimer = window.setTimeout(requestFrame, Number(intervalSelect.value));
    }
  };

  function requestFrame() {
    if (running) void processFrame();
  }

  const snapshot = () => {
    if (!running || !video.videoWidth) return null;
    captureCanvas.width = video.videoWidth;
    captureCanvas.height = video.videoHeight;
    const captureContext = captureCanvas.getContext("2d");
    captureContext.drawImage(video, 0, 0, captureCanvas.width, captureCanvas.height);
    captureContext.drawImage(canvas, 0, 0, captureCanvas.width, captureCanvas.height);
    return captureCanvas.toDataURL("image/png");
  };

  startButton.addEventListener("click", startWebcam);
  stopButton.addEventListener("click", () => {
    stopWebcam();
    setStatus("Webcam stopped.", true);
  });
  cameraSelect.addEventListener("change", async () => {
    if (!running) return;
    stopWebcam();
    await startWebcam();
  });
  captureButton.addEventListener("click", () => {
    lastSnapshot = snapshot();
    if (!lastSnapshot) {
      setStatus("Wait for the camera to start before capturing an image.");
      return;
    }
    downloadButton.disabled = false;
    setStatus("Detection image captured. Download it whenever you’re ready.", true);
  });
  downloadButton.addEventListener("click", () => {
    if (!lastSnapshot) return;
    const link = document.createElement("a");
    link.href = lastSnapshot;
    link.download = `yolo-webcam-${new Date().toISOString().replaceAll(":", "-")}.png`;
    link.click();
  });
  window.addEventListener("pagehide", stopWebcam);
  window.addEventListener("beforeunload", stopWebcam);
  void updateCameras();
})();

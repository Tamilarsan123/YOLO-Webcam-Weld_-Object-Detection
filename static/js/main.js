(() => {
  const modelState = document.getElementById("modelState");
  const modelStateText = document.getElementById("modelStateText");
  const confidenceSlider = document.getElementById("confidenceSlider");
  const confidenceValue = document.getElementById("confidenceValue");
  const imageSizeSelect = document.getElementById("imageSizeSelect");
  const configMessage = document.getElementById("configMessage");
  const tabButtons = [...document.querySelectorAll(".tab")];
  let configQueue = Promise.resolve();
  let configTimer;

  window.modelReady = false;
  window.detectionConfig = { confidence: 0.4, image_size: 640 };

  window.showMessage = (element, text, isSuccess = false) => {
    element.textContent = text;
    element.classList.remove("hidden", "success");
    if (isSuccess) element.classList.add("success");
  };

  window.hideMessage = (element) => {
    element.textContent = "";
    element.classList.add("hidden");
    element.classList.remove("success");
  };

  window.updateStats = (result) => {
    document.getElementById("totalObjects").textContent = result.total_objects;
    document.getElementById("uniqueClasses").textContent = result.unique_classes;
    document.getElementById("inferenceTime").textContent = Number(result.inference_time_ms).toFixed(1);
    document.getElementById("resultLiveDot").classList.add("result-live-dot");
  };

  window.renderDetections = (detections) => {
    const body = document.getElementById("resultsTableBody");
    const noResults = document.getElementById("noResultsMessage");
    const tableWrap = document.getElementById("resultsTableWrap");
    const count = document.getElementById("resultCount");
    body.replaceChildren();
    count.textContent = String(detections.length);
    if (!detections.length) {
      tableWrap.classList.add("hidden");
      noResults.classList.remove("hidden");
      return;
    }

    tableWrap.classList.remove("hidden");
    noResults.classList.add("hidden");
    for (const detection of detections) {
      const row = document.createElement("tr");
      const nameCell = document.createElement("td");
      nameCell.textContent = detection.class_name;
      const confidenceCell = document.createElement("td");
      confidenceCell.className = "confidence-cell";
      confidenceCell.textContent = `${(detection.confidence * 100).toFixed(1)}%`;
      const boxCell = document.createElement("td");
      boxCell.textContent = detection.bbox.map((point) => Math.round(point)).join(", ");
      row.append(nameCell, confidenceCell, boxCell);
      body.append(row);
    }
  };

  const showModelStatus = (ready, device) => {
    window.modelReady = ready;
    modelState.classList.toggle("ready", ready);
    modelState.classList.toggle("error", !ready);
    modelStateText.textContent = ready ? `Model ready · ${device.toUpperCase()}` : "Model unavailable";
  };

  const loadHealth = async () => {
    try {
      const response = await fetch("/api/health");
      if (!response.ok) throw new Error("Health request failed.");
      const health = await response.json();
      showModelStatus(Boolean(health.model_loaded), health.device || "cpu");
      if (!health.model_loaded) {
        window.showMessage(
          document.getElementById("imageMessage"),
          "The model did not load. Check the console for setup details, then restart the app.",
        );
      }
    } catch {
      showModelStatus(false, "cpu");
      window.showMessage(
        document.getElementById("imageMessage"),
        "Cannot reach the local detection server. Make sure the app is running and refresh this page.",
      );
    }
  };

  const saveConfig = () => {
    configMessage.textContent = "";
    configMessage.style.color = "";
    window.detectionConfig = {
      confidence: Number(confidenceSlider.value) / 100,
      image_size: Number(imageSizeSelect.value),
    };
    configQueue = configQueue
      .then(async () => {
        const response = await fetch("/api/config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(window.detectionConfig),
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Could not update model settings.");
        window.detectionConfig = {
          confidence: body.confidence,
          image_size: body.image_size,
        };
        configMessage.textContent = "Settings applied";
        window.setTimeout(() => {
          if (configMessage.textContent === "Settings applied") configMessage.textContent = "";
        }, 1800);
      })
      .catch((error) => {
        configMessage.textContent = error.message;
        configMessage.style.color = "var(--red)";
      });
  };

  confidenceSlider.addEventListener("input", () => {
    confidenceValue.textContent = `${confidenceSlider.value}%`;
    const percentage = Number(confidenceSlider.value);
    confidenceSlider.style.background = `linear-gradient(90deg, #75d8e8 0%, #75d8e8 ${percentage}%, #2b3a49 ${percentage}%, #2b3a49 100%)`;
    window.clearTimeout(configTimer);
    configTimer = window.setTimeout(saveConfig, 250);
  });
  imageSizeSelect.addEventListener("change", saveConfig);

  for (const button of tabButtons) {
    button.addEventListener("click", () => {
      for (const tab of tabButtons) {
        const selected = tab === button;
        tab.classList.toggle("active", selected);
        tab.setAttribute("aria-selected", String(selected));
        const panel = document.getElementById(tab.dataset.panel);
        panel.hidden = !selected;
        panel.classList.toggle("active", selected);
      }
      if (button.dataset.panel !== "webcamPanel" && window.stopWebcam) {
        window.stopWebcam();
      }
    });
  }

  loadHealth();
})();

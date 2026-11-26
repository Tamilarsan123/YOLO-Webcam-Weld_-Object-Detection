(() => {
  const fileInput = document.getElementById("imageInput");
  const dropzone = document.getElementById("dropzone");
  const browseButton = document.getElementById("browseButton");
  const clearButton = document.getElementById("clearImageButton");
  const detectButton = document.getElementById("detectButton");
  const downloadButton = document.getElementById("downloadImageButton");
  const message = document.getElementById("imageMessage");
  const previews = document.getElementById("imagePreviews");
  const actions = document.getElementById("imageActions");
  const emptyNote = document.getElementById("imageEmptyNote");
  const originalImage = document.getElementById("originalImage");
  const processedImage = document.getElementById("processedImage");
  const processedPlaceholder = document.getElementById("processedPlaceholder");
  const imageState = document.getElementById("detectionImageState");
  let selectedFile = null;
  let imageUrl = null;

  const resetResults = () => {
    processedImage.removeAttribute("src");
    processedPlaceholder.classList.remove("hidden");
    imageState.textContent = "READY";
    downloadButton.classList.add("hidden");
    document.getElementById("totalObjects").textContent = "—";
    document.getElementById("uniqueClasses").textContent = "—";
    document.getElementById("inferenceTime").textContent = "—";
    document.getElementById("resultCount").textContent = "0";
    document.getElementById("resultsTableBody").innerHTML =
      '<tr class="empty-row"><td colspan="3">Results will appear after detection.</td></tr>';
    document.getElementById("resultsTableWrap").classList.remove("hidden");
    document.getElementById("noResultsMessage").classList.add("hidden");
  };

  const clearSelection = () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = null;
    selectedFile = null;
    fileInput.value = "";
    originalImage.removeAttribute("src");
    previews.classList.add("hidden");
    actions.classList.add("hidden");
    dropzone.classList.remove("hidden");
    emptyNote.classList.remove("hidden");
    resetResults();
    window.hideMessage(message);
  };

  const chooseFile = (file) => {
    window.hideMessage(message);
    const extension = file?.name?.split(".").pop()?.toLowerCase();
    if (!file || !["jpg", "jpeg", "png"].includes(extension)) {
      window.showMessage(message, "Choose a JPG, JPEG, or PNG image.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      window.showMessage(message, "This file is larger than the 10 MB limit.");
      return;
    }
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    selectedFile = file;
    imageUrl = URL.createObjectURL(file);
    originalImage.src = imageUrl;
    originalImage.onload = () => {
      document.getElementById("originalDimensions").textContent =
        `${originalImage.naturalWidth} × ${originalImage.naturalHeight}`;
    };
    document.getElementById("selectedFileName").textContent = file.name;
    dropzone.classList.add("hidden");
    previews.classList.remove("hidden");
    actions.classList.remove("hidden");
    emptyNote.classList.add("hidden");
    resetResults();
  };

  browseButton.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("click", (event) => {
    if (!event.target.closest("button")) fileInput.click();
  });
  dropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      fileInput.click();
    }
  });
  fileInput.addEventListener("change", () => chooseFile(fileInput.files[0]));
  for (const eventName of ["dragenter", "dragover"]) {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropzone.classList.add("drag-over");
    });
  }
  for (const eventName of ["dragleave", "drop"]) {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropzone.classList.remove("drag-over");
    });
  }
  dropzone.addEventListener("drop", (event) => chooseFile(event.dataTransfer.files[0]));
  clearButton.addEventListener("click", clearSelection);

  detectButton.addEventListener("click", async () => {
    if (!selectedFile) return;
    if (!window.modelReady) {
      window.showMessage(message, "The model is not ready. Check its status above.");
      return;
    }
    const formData = new FormData();
    formData.append("image", selectedFile);
    detectButton.disabled = true;
    detectButton.classList.add("loading");
    detectButton.setAttribute("aria-label", "Detecting objects");
    window.hideMessage(message);
    imageState.textContent = "PROCESSING";
    processedPlaceholder.classList.remove("hidden");
    processedPlaceholder.textContent = "Detecting objects…";

    try {
      const response = await fetch("/api/detect-image", { method: "POST", body: formData });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Image detection failed.");
      processedImage.src = `data:image/png;base64,${result.processed_image}`;
      processedPlaceholder.classList.add("hidden");
      imageState.textContent = "COMPLETE";
      downloadButton.href = processedImage.src;
      downloadButton.classList.remove("hidden");
      window.updateStats(result);
      window.renderDetections(result.detections);
      if (!result.total_objects) {
        window.showMessage(message, "No objects detected. Try lowering the confidence threshold or using a clearer image.");
      }
    } catch (error) {
      processedPlaceholder.textContent = "Detection unavailable";
      imageState.textContent = "FAILED";
      window.showMessage(message, error.message || "Cannot connect to the local detection server.");
    } finally {
      detectButton.disabled = false;
      detectButton.classList.remove("loading");
      detectButton.removeAttribute("aria-label");
    }
  });

  window.addEventListener("beforeunload", () => {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
  });
})();

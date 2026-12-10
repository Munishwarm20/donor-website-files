(function () {
  const image = document.getElementById("cameraStream");
  const placeholder = document.getElementById("cameraPlaceholder");
  const startButton = document.getElementById("startCamera");
  const stopButton = document.getElementById("stopCamera");
  const errorLabel = document.getElementById("cameraError");
  let pollTimer;

  async function requestJson(url, options) {
    const response = await fetch(url, options);
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || "Request failed.");
    return data;
  }

  function updateController(enabled, paused) {
    const state = document.getElementById("controllerState") || document.getElementById("controllerBannerState");
    if (state) {
      state.innerHTML = "<span class='status-dot " + (enabled ? "is-on" : "is-off") + "'></span>" +
        (enabled ? (paused ? "Control paused" : "Control enabled") : "Control disabled");
    }
  }

  function updateCamera(status) {
    const label = document.getElementById("liveCameraLabel");
    const dot = document.getElementById("liveCameraDot");
    if (label) label.textContent = status.running ? "Camera running" : "Camera stopped";
    if (dot) {
      dot.classList.toggle("is-on", status.running);
      dot.classList.toggle("is-off", !status.running);
    }
    if (startButton) startButton.disabled = status.running;
    if (stopButton) stopButton.disabled = !status.running;
    if (image && placeholder) {
      image.hidden = !status.running;
      placeholder.hidden = status.running;
      if (status.running && !image.src) image.src = "/video_feed";
      if (!status.running) image.removeAttribute("src");
    }
    const error = document.getElementById("cameraError");
    if (error) error.textContent = status.error || "";
    const gesture = document.getElementById("detectedGesture");
    const confidence = document.getElementById("confidenceValue");
    const hands = document.getElementById("handsDetected");
    const action = document.getElementById("mappedAction");
    if (gesture) gesture.textContent = status.gesture || "No gesture";
    if (confidence) confidence.textContent = status.confidence == null ? "Not available" : Math.round(status.confidence * 100) + "%";
    if (hands) hands.textContent = status.hands_detected || 0;
    if (action) action.textContent = status.action || "—";
    updateController(status.controller_enabled, status.controller_paused);
  }

  async function refreshStatus() {
    try {
      const response = await fetch("/api/status");
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || "Could not read application status.");
      updateCamera(data.status);
    } catch (error) {
      if (errorLabel) errorLabel.textContent = error.message;
    }
  }

  async function loadControlGestures() {
    const cards = document.querySelectorAll(".gesture-card[data-gesture]");
    if (!cards.length) return;
    try {
      const data = await requestJson("/api/gestures");
      data.gestures.forEach(function (item) {
        const card = document.querySelector('[data-gesture="' + item.gesture_name.replace(/"/g, '\\"') + '"]');
        if (!card) return;
        const description = card.querySelector("p");
        const enabled = card.querySelector(".gesture-enabled");
        if (description) description.textContent = data.actions[item.action] || item.action;
        if (enabled) {
          enabled.textContent = item.enabled ? "Enabled" : "Disabled";
          enabled.style.color = item.enabled ? "#65d8ac" : "#899bb1";
        }
      });
    } catch (error) {
      if (window.showToast) window.showToast(error.message, true);
    }
  }

  if (startButton) {
    startButton.addEventListener("click", async function () {
      startButton.disabled = true;
      if (errorLabel) errorLabel.textContent = "";
      try {
        const result = await requestJson("/api/camera/start", { method: "POST" });
        updateCamera(result.status);
      } catch (error) {
        if (errorLabel) errorLabel.textContent = error.message;
        if (window.showToast) window.showToast(error.message, true);
        startButton.disabled = false;
      }
    });
  }
  if (stopButton) {
    stopButton.addEventListener("click", async function () {
      try {
        const result = await requestJson("/api/camera/stop", { method: "POST" });
        updateCamera(result.status);
      } catch (error) {
        if (window.showToast) window.showToast(error.message, true);
      }
    });
  }

  async function setController(enabled) {
    if (enabled && !window.confirm("Allow this application to control mouse movement, scrolling, clicks, and volume from recognized gestures?")) return;
    try {
      const result = await requestJson("/api/controller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: enabled })
      });
      updateController(result.controller_enabled, result.controller_paused);
      if (window.showToast) window.showToast(enabled ? "Computer control enabled." : "Emergency stop activated. Control permission revoked.");
      await refreshStatus();
    } catch (error) {
      if (window.showToast) window.showToast(error.message, true);
    }
  }

  ["enableController", "controlsEnable"].forEach(function (id) {
    const button = document.getElementById(id);
    if (button) button.addEventListener("click", function () { setController(true); });
  });
  ["emergencyStop", "controlsStop"].forEach(function (id) {
    const button = document.getElementById(id);
    if (button) button.addEventListener("click", function () {
      if (window.confirm("Stop all gesture-driven computer control now?")) setController(false);
    });
  });

  refreshStatus();
  loadControlGestures();
  if (document.getElementById("liveCameraLabel")) {
    pollTimer = setInterval(refreshStatus, 700);
  }
  window.addEventListener("beforeunload", function () {
    if (pollTimer) clearInterval(pollTimer);
  });
}());

(function () {
  const list = document.getElementById("settingsList");
  const count = document.getElementById("settingsCount");
  const status = document.getElementById("saveStatus");
  let actionOptions = {};

  const gestureIcons = {
    "Index Finger": "bi-cursor",
    "Two Fingers": "bi-arrows-vertical",
    "Thumbs Up": "bi-hand-thumbs-up",
    "Thumbs Down": "bi-hand-thumbs-down",
    "Fist": "bi-hand-fist",
    "Open Palm": "bi-hand",
    "OK Gesture": "bi-circle"
  };

  function makeField(labelText, control) {
    const wrapper = document.createElement("div");
    wrapper.className = "setting-field";
    const label = document.createElement("label");
    label.textContent = labelText;
    wrapper.append(label, control);
    return wrapper;
  }

  function buildRow(item) {
    const row = document.createElement("div");
    row.className = "setting-row";
    row.dataset.gesture = item.gesture_name;

    const name = document.createElement("div");
    name.className = "setting-name";
    const icon = document.createElement("span");
    icon.className = "gesture-symbol";
    const iconElement = document.createElement("i");
    iconElement.className = "bi " + (gestureIcons[item.gesture_name] || "bi-hand-index");
    icon.appendChild(iconElement);
    const title = document.createElement("strong");
    title.textContent = item.gesture_name;
    name.append(icon, title);

    const action = document.createElement("select");
    action.className = "app-select action-select";
    Object.keys(actionOptions).forEach(function (key) {
      const option = document.createElement("option");
      option.value = key;
      option.textContent = actionOptions[key];
      option.selected = key === item.action;
      action.appendChild(option);
    });

    const sensitivity = document.createElement("input");
    sensitivity.className = "app-range sensitivity-range";
    sensitivity.type = "range";
    sensitivity.min = "0.5";
    sensitivity.max = "1.5";
    sensitivity.step = "0.1";
    sensitivity.value = item.sensitivity;

    const rangeLabel = document.createElement("label");
    rangeLabel.innerHTML = "Sensitivity <span class='range-value'>" + Number(item.sensitivity).toFixed(1) + "×</span>";
    sensitivity.addEventListener("input", function () {
      rangeLabel.querySelector(".range-value").textContent = Number(sensitivity.value).toFixed(1) + "×";
    });
    const sensitivityField = document.createElement("div");
    sensitivityField.className = "setting-field";
    sensitivityField.append(rangeLabel, sensitivity);

    const cooldown = document.createElement("select");
    cooldown.className = "app-select cooldown-select";
    [250, 500, 800, 1200, 2000, 3000].forEach(function (value) {
      const option = document.createElement("option");
      option.value = String(value);
      option.textContent = value + " ms";
      option.selected = value === Number(item.cooldown_ms);
      cooldown.appendChild(option);
    });

    const toggleWrap = document.createElement("div");
    toggleWrap.className = "setting-toggle";
    const toggleLabel = document.createElement("label");
    toggleLabel.className = "form-check form-switch m-0";
    const toggle = document.createElement("input");
    toggle.className = "form-check-input app-switch enabled-toggle";
    toggle.type = "checkbox";
    toggle.checked = item.enabled;
    toggle.setAttribute("aria-label", "Enable " + item.gesture_name);
    toggleLabel.appendChild(toggle);
    toggleWrap.appendChild(toggleLabel);

    row.append(name, makeField("Action", action), sensitivityField, makeField("Cooldown", cooldown), toggleWrap);
    return row;
  }

  async function load() {
    try {
      const response = await fetch("/api/gestures");
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || "Could not load gesture settings.");
      actionOptions = data.actions;
      list.replaceChildren.apply(list, data.gestures.map(buildRow));
      count.textContent = data.gestures.length + " gestures";
    } catch (error) {
      list.textContent = error.message;
      if (window.showToast) window.showToast(error.message, true);
    }
  }

  async function save() {
    const payload = Array.from(list.querySelectorAll(".setting-row")).map(function (row) {
      return {
        gesture_name: row.dataset.gesture,
        action: row.querySelector(".action-select").value,
        sensitivity: Number(row.querySelector(".sensitivity-range").value),
        cooldown_ms: Number(row.querySelector(".cooldown-select").value),
        enabled: row.querySelector(".enabled-toggle").checked
      };
    });
    try {
      const response = await fetch("/api/gestures", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gestures: payload })
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || "Could not save settings.");
      if (status) status.textContent = "Saved to the local database.";
      if (window.showToast) window.showToast("Gesture settings saved.");
    } catch (error) {
      if (status) status.textContent = error.message;
      if (window.showToast) window.showToast(error.message, true);
    }
  }

  document.getElementById("saveSettings").addEventListener("click", save);
  document.getElementById("saveSettingsBottom").addEventListener("click", save);
  load();
}());

(function () {
  const chartColors = ["#4b9fff", "#a48aff", "#39d6a0", "#ffbf69", "#ff7789", "#63d4df", "#c293ff"];
  let chart;

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (char) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char];
    });
  }

  function setStatus(element, enabled) {
    element.classList.toggle("is-on", enabled);
    element.classList.toggle("is-off", !enabled);
  }

  function renderChart(rows) {
    const canvas = document.getElementById("activityChart");
    const labels = rows.map(function (row) { return row.hour; });
    const counts = rows.map(function (row) { return row.count; });
    if (chart) {
      chart.data.labels = labels;
      chart.data.datasets[0].data = counts;
      chart.update("none");
      return;
    }
    chart = new Chart(canvas, {
      type: "line",
      data: { labels: labels, datasets: [{ data: counts, label: "Detections", borderColor: "#4b9fff", backgroundColor: "rgba(75,159,255,.13)", fill: true, tension: .38, pointRadius: 3, pointHoverRadius: 5, pointBackgroundColor: "#7bbaff", borderWidth: 2 }] },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { backgroundColor: "#14243b", titleColor: "#eaf1fb", bodyColor: "#a9bbd1", borderColor: "rgba(153,183,220,.18)", borderWidth: 1 } },
        scales: {
          x: { grid: { display: false }, ticks: { color: "#8193aa", maxTicksLimit: 8, font: { size: 9 } }, border: { display: false } },
          y: { beginAtZero: true, ticks: { precision: 0, color: "#8193aa", font: { size: 9 } }, grid: { color: "rgba(153,183,220,.08)" }, border: { display: false } }
        }
      }
    });
  }

  function renderRecent(rows) {
    const target = document.getElementById("recentActivities");
    if (!rows.length) {
      target.innerHTML = '<tr><td colspan="4" class="empty-state">No gesture activity recorded yet. Start detection to create your first record.</td></tr>';
      return;
    }
    target.innerHTML = rows.map(function (item) {
      return "<tr><td><strong>" + escapeHtml(item.gesture_name) + "</strong></td><td>" + escapeHtml(item.detected_action) + "</td><td>" + escapeHtml(item.detected_at) + "</td><td><span class='status-badge'>" + escapeHtml(item.detection_status.replaceAll("_", " ")) + "</span></td></tr>";
    }).join("");
  }

  function renderUsage(rows) {
    const target = document.getElementById("usageList");
    if (!rows.length) {
      target.innerHTML = '<div class="empty-state">Gesture statistics will appear here after detections.</div>';
      return;
    }
    const maximum = Math.max.apply(null, rows.map(function (item) { return item.count; }));
    target.innerHTML = rows.slice(0, 7).map(function (item, index) {
      const width = Math.max(3, Math.round(item.count / maximum * 100));
      return "<div class='usage-item'><span>" + escapeHtml(item.gesture_name) + "</span><div class='usage-track'><div class='usage-fill' style='width:" + width + "%;background:" + chartColors[index % chartColors.length] + "'></div></div><span class='usage-count'>" + item.count + "</span></div>";
    }).join("");
  }

  async function loadDashboard() {
    try {
      const response = await fetch("/api/dashboard");
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || "Dashboard data is unavailable.");
      document.getElementById("totalGestures").textContent = data.total_gestures;
      document.getElementById("activeGestures").textContent = data.active_gestures;
      document.getElementById("controllerStatus").textContent = data.controller_enabled ? "Enabled" : "Disabled";
      document.getElementById("controllerHint").textContent = data.controller_enabled ? "Permission granted" : "Permission required";
      document.getElementById("webcamStatus").textContent = data.webcam_running ? "Running" : "Stopped";
      document.getElementById("webcamHint").textContent = data.webcam_running ? "Feed is active" : "Start from live detection";
      setStatus(document.getElementById("controllerDot"), data.controller_enabled);
      setStatus(document.getElementById("webcamDot"), data.webcam_running);
      renderRecent(data.recent_activities);
      renderUsage(data.usage);
      renderChart(data.hourly_activity);
    } catch (error) {
      window.showToast(error.message, true);
    }
  }

  loadDashboard();
  setInterval(loadDashboard, 15000);
}());

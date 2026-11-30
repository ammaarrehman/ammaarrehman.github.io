/* skills section: vanilla tabs. "::label" entries render as group labels. */
(function () {
  var root = document.getElementById("skills-app");
  if (!root) return;
  var groups = {
    cloud_infra: ["AWS Certified Cloud Practitioner", "S3", "CloudFront", "Terraform", "Docker"],
    security_grc: ["::assessment exposure", "NIST Cybersecurity Framework", "CIS Controls", "Discover5", "Ready5", "::application controls", "Role-based access", "PostgreSQL row-level security"],
    systems_networking: ["CompTIA Tech+", "Linux", "DNS / DNSSEC", "Unbound", "AdGuard Home", "keepalived / VRRP", "Tailscale"],
    monitoring: ["Prometheus", "Grafana", "NVMe SMART", "DNS probes"],
    programming: ["React", "TypeScript", "Python", "SQL", "Supabase", "GitHub Actions", "Automated testing"],
    ai_automation: ["Claude API", "Google Apps Script", "Prompt evaluation"]
  };
  var tabs = root.querySelector(".stack-tabs");
  var chips = root.querySelector(".stack-chips");
  var label = root.querySelector(".stack-active");
  var buttons = [];

  function show(name) {
    buttons.forEach(function (b) {
      var on = b.textContent === name;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.tabIndex = on ? 0 : -1;
    });
    label.textContent = name;
    chips.innerHTML = "";
    groups[name].forEach(function (item, i) {
      var s = document.createElement("span");
      if (item.indexOf("::") === 0) { s.className = "grp"; s.textContent = item.slice(2); }
      else s.textContent = item;
      s.style.setProperty("--i", i);
      chips.appendChild(s);
    });
  }

  Object.keys(groups).forEach(function (name) {
    var b = document.createElement("button");
    b.type = "button";
    b.setAttribute("role", "tab");
    b.textContent = name;
    b.addEventListener("click", function () { show(name); });
    tabs.appendChild(b);
    buttons.push(b);
  });

  tabs.addEventListener("keydown", function (e) {
    var i = buttons.indexOf(document.activeElement);
    if (i < 0 || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
    var n = buttons[(i + (e.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length];
    n.focus(); n.click(); e.preventDefault();
  });

  show("cloud_infra");
})();

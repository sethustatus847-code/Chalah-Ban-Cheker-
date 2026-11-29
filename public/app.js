const phoneInput = document.getElementById("phone");
const checkBtn = document.getElementById("checkBtn");
const clearBtn = document.getElementById("clearBtn");
const resultBox = document.getElementById("result");
const errorBox = document.getElementById("error");

clearBtn.addEventListener("click", () => {
  phoneInput.value = "";
  phoneInput.focus();
  resultBox.classList.add("hidden");
  errorBox.classList.add("hidden");
});

function valueOrFallback(value) {
  if (value === null || value === undefined || value === "") return "Not provided";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function showError(message) {
  errorBox.textContent = message || "Something went wrong. Please try again.";
  errorBox.classList.remove("hidden");
  resultBox.classList.add("hidden");
}

function renderResult(data) {
  const phone = data.phone || {};
  const result = data.result || {};
  const ban = result.banInfo || {};
  const banned = result.isBanned === true;
  const notBanned = result.isBanned === false;
  const badge = document.getElementById("statusBadge");

  document.getElementById("resultTitle").textContent =
    banned ? "Ban detected" : notBanned ? "No ban reported" : "Status unavailable";
  badge.textContent = banned ? "BANNED" : notBanned ? "NOT BANNED" : "UNKNOWN";
  badge.className = "badge " + (banned ? "banned" : notBanned ? "clear" : "");
  document.getElementById("resultNumber").textContent =
    phone.e164 || result.number || phone.input || "—";
  document.getElementById("banType").textContent = valueOrFallback(ban.banType);
  document.getElementById("banDate").textContent = valueOrFallback(ban.banDate);
  document.getElementById("banTime").textContent = valueOrFallback(ban.banTime);
  document.getElementById("violationType").textContent = valueOrFallback(ban.violationType);
  document.getElementById("violationReason").textContent = valueOrFallback(ban.violationReason);
  document.getElementById("appealStatus").textContent = valueOrFallback(ban.appealStatus);
  document.getElementById("canAppeal").textContent = valueOrFallback(ban.canAppeal);
  document.getElementById("requestId").textContent = valueOrFallback(data.requestId);

  let note = "Details above are shown only when the API provider supplies them. Missing fields cannot be reliably inferred.";
  if (banned && /permanent/i.test(String(ban.banType || ""))) {
    note = "The provider identifies this as a permanent ban. The ban date/time are displayed only if returned by the API.";
  } else if (banned) {
    note = "The provider reports a ban, but has not confirmed that it is permanent. Check the ban type and appeal details.";
  } else if (notBanned) {
    note = "The provider did not report a ban for this number at the time of this check. This is not an official WhatsApp confirmation.";
  }
  document.getElementById("resultNote").textContent = note;
  document.getElementById("rawJson").textContent = JSON.stringify(data, null, 2);
  resultBox.classList.remove("hidden");
  errorBox.classList.add("hidden");
  resultBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

async function checkNumber() {
  const number = phoneInput.value.trim();
  if (!number) return showError("Please enter a phone number with its country code.");

  checkBtn.disabled = true;
  checkBtn.querySelector(".btn-label").textContent = "CHECKING...";
  errorBox.classList.add("hidden");
  resultBox.classList.add("hidden");

  try {
    const response = await fetch("/api/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ number })
    });
    const data = await response.json();
    if (!response.ok || data.ok === false) {
      throw new Error(data.error?.message || data.message || "The status provider could not complete this check.");
    }
    renderResult(data);
  } catch (error) {
    showError(error.message);
  } finally {
    checkBtn.disabled = false;
    checkBtn.querySelector(".btn-label").textContent = "CHECK NUMBER";
  }
}

checkBtn.addEventListener("click", checkNumber);
phoneInput.addEventListener("keydown", event => {
  if (event.key === "Enter") checkNumber();
});


// ---- Visitor counter ----
(async function trackVisit() {
  const el = document.getElementById("visitorCount");
  try {
    const r = await fetch("/api/visit", { method: "POST" });
    const d = await r.json();
    if (d.ok) el.textContent = Number(d.visitors).toLocaleString();
  } catch { /* leave placeholder */ }
})();

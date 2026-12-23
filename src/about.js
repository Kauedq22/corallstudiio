const aboutSection = document.getElementById("sobre");
const aboutCards = [...document.querySelectorAll(".about-card")];
const aboutInfoPanel = document.getElementById("about-info-panel");
const aboutInfoEyebrow = document.getElementById("about-info-eyebrow");
const aboutInfoTitle = document.getElementById("about-info-title");
const aboutInfoCopy = document.getElementById("about-info-copy");
const aboutDialog = document.getElementById("about-dialog");
const aboutDialogTitle = document.getElementById("about-dialog-title");
const aboutDialogCopy = document.getElementById("about-dialog-copy");
const aboutDialogClose = document.getElementById("about-dialog-close");
const menuToggle = document.getElementById("menu-toggle");
const defaultAboutInfo = {
  eyebrow: aboutInfoEyebrow?.textContent ?? "",
  title: aboutInfoTitle?.textContent ?? "",
  copy: aboutInfoCopy?.textContent ?? "",
};

function showAboutInfo(card) {
  if (!aboutInfoPanel || !aboutInfoCopy) return;

  if (aboutInfoEyebrow) aboutInfoEyebrow.textContent = "Conheça o Coral";
  if (aboutInfoTitle) aboutInfoTitle.textContent = card.dataset.aboutTitle ?? "";
  aboutInfoCopy.textContent = card.dataset.aboutCopy ?? "";
  aboutInfoPanel.classList.add("is-active");
}

function resetAboutInfo() {
  if (!aboutInfoPanel || !aboutInfoCopy) return;

  if (aboutInfoEyebrow) aboutInfoEyebrow.textContent = defaultAboutInfo.eyebrow;
  if (aboutInfoTitle) aboutInfoTitle.textContent = defaultAboutInfo.title;
  aboutInfoCopy.textContent = defaultAboutInfo.copy;
  aboutInfoPanel.classList.remove("is-active");
}

function openAboutDialog(card) {
  aboutDialogTitle.textContent = card.dataset.aboutTitle;
  aboutDialogCopy.textContent = card.dataset.aboutCopy;
  aboutDialog.showModal();
  aboutDialogClose.focus();
}

aboutCards.forEach((card) => {
  card.addEventListener("click", () => openAboutDialog(card));
  card.addEventListener("contextmenu", (event) => event.preventDefault());
});

aboutSection.addEventListener("pointerleave", resetAboutInfo);
aboutSection.addEventListener("focusout", (event) => {
  if (!aboutSection.contains(event.relatedTarget)) resetAboutInfo();
});

aboutDialogClose.addEventListener("click", () => aboutDialog.close());
aboutDialog.addEventListener("close", resetAboutInfo);
aboutDialog.addEventListener("click", (event) => {
  if (event.target === aboutDialog) aboutDialog.close();
});

document.querySelector('.side-menu a[href="#sobre"]')?.addEventListener("click", () => {
  if (menuToggle) menuToggle.checked = false;
});

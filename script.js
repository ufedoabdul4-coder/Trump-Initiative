const menuToggle = document.querySelector(".menu-toggle");
const primaryNav = document.querySelector(".primary-nav");

if (menuToggle && primaryNav) {
  menuToggle.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isOpen));
    menuToggle.querySelector(".sr-only").textContent = isOpen ? "Open navigation" : "Close navigation";
    primaryNav.classList.toggle("is-open", !isOpen);
  });

  primaryNav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.querySelector(".sr-only").textContent = "Open navigation";
      primaryNav.classList.remove("is-open");
    });
  });
}

const applicationForm = document.querySelector("#application-form");
const retirementInfoForm = document.querySelector("#retirement-info-form");
const imageInput = document.querySelector("#idea-images");
const imagePreviews = document.querySelector("#image-previews");
const submitStatus = document.querySelector("#submit-status");
const requestStatus = document.querySelector("#request-status");
const applicationConfig = window.applicationConfig || {};
let previewUrls = [];

if (imageInput && imagePreviews) {
  imageInput.addEventListener("change", () => {
    previewUrls.forEach((url) => URL.revokeObjectURL(url));
    previewUrls = [];
    imagePreviews.replaceChildren();

    const previousError = imageInput.parentElement.querySelector(".image-error");
    if (previousError) previousError.remove();

    const files = Array.from(imageInput.files);
    const totalSize = files.reduce((total, file) => total + file.size, 0);
    const invalidFiles = files.length > 5
      || totalSize > 7 * 1024 * 1024
      || files.some((file) => !file.type.startsWith("image/") || file.size > 5 * 1024 * 1024);

    if (invalidFiles) {
      imageInput.value = "";
      const error = document.createElement("p");
      error.className = "image-error";
      error.setAttribute("role", "alert");
      error.textContent = "Choose up to 5 images, each 5 MB or less, with a combined size under 7 MB.";
      imageInput.parentElement.append(error);
      return;
    }

    files.forEach((file) => {
      const url = URL.createObjectURL(file);
      previewUrls.push(url);
      const image = document.createElement("img");
      image.src = url;
      image.alt = `Preview of ${file.name}`;
      imagePreviews.append(image);
    });
  });
}

if (applicationForm && submitStatus) {
  applicationForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = applicationForm.querySelector('button[type="submit"]');

    if (!applicationConfig.submitEndpoint) {
      submitStatus.textContent = "The submission service is not configured yet. Complete the form setup before accepting applications.";
      submitStatus.hidden = false;
      return;
    }

    if (window.location.protocol === "file:") {
      submitStatus.textContent = "Open this form through the local web server at http://127.0.0.1:8765/register.html. Opening the HTML file directly blocks secure submission.";
      submitStatus.hidden = false;
      return;
    }

    submitButton.disabled = true;
    submitStatus.textContent = "Submitting your application…";
    submitStatus.hidden = false;

    try {
      const formData = new FormData(applicationForm);
      const response = await fetch(applicationConfig.submitEndpoint, {
        method: "POST",
        body: formData
      });
      const result = await response.json();

      if (!response.ok || !result || result.success !== true) {
        throw new Error(result && result.message ? result.message : `The submission service returned ${response.status}.`);
      }

      submitStatus.textContent = "Your submission has been received. Please expect a reply within 1–3 days.";
      applicationForm.reset();
      previewUrls.forEach((url) => URL.revokeObjectURL(url));
      previewUrls = [];
      if (imagePreviews) imagePreviews.replaceChildren();
    } catch (error) {
      console.error("Application submission failed:", error);
      submitStatus.textContent = "Your application was not confirmed as received. Check your connection and form setup, then try again.";
      submitButton.disabled = false;
    }
  });
}

if (retirementInfoForm && requestStatus) {
  retirementInfoForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = retirementInfoForm.querySelector('button[type="submit"]');

    if (!applicationConfig.submitEndpoint) {
      requestStatus.textContent = "The submission service is not configured yet.";
      requestStatus.hidden = false;
      return;
    }

    if (window.location.protocol === "file:") {
      requestStatus.textContent = "Open this page through the local web server. Opening the HTML file directly blocks secure submission.";
      requestStatus.hidden = false;
      return;
    }

    submitButton.disabled = true;
    requestStatus.textContent = "Sending your information request…";
    requestStatus.hidden = false;

    try {
      const response = await fetch(applicationConfig.submitEndpoint, {
        method: "POST",
        body: new FormData(retirementInfoForm)
      });
      const result = await response.json();

      if (!response.ok || !result || result.success !== true) {
        throw new Error(result && result.message ? result.message : `The submission service returned ${response.status}.`);
      }

      requestStatus.textContent = "Your information request was sent.";
      retirementInfoForm.reset();
    } catch (error) {
      console.error("401(k) information request failed:", error);
      requestStatus.textContent = "Your request was not confirmed as received. Check your connection and try again.";
      submitButton.disabled = false;
    }
  });
}

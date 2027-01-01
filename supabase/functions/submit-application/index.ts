import { createClient } from "npm:@supabase/supabase-js@2";

const imageBucket = "idea-application-images";
const signedUrlLifetimeSeconds = 30 * 24 * 60 * 60;
const maxImageCount = 5;
const maxImageBytes = 5 * 1024 * 1024;
const maxTotalImageBytes = 7 * 1024 * 1024;
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function jsonResponse(body: Record<string, unknown>, status: number, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Content-Type": "application/json",
      "Vary": "Origin"
    }
  });
}

function getText(form: FormData, name: string, maxLength: number) {
  const value = form.get(name);
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

Deno.serve(async (request) => {
  const origin = request.headers.get("origin") ?? "";
  const allowedOrigins = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  if (request.method === "OPTIONS") {
    if (!allowedOrigins.includes(origin)) return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Vary": "Origin"
      }
    });
  }

  if (request.method !== "POST") {
    return jsonResponse({ success: false, message: "Method not allowed." }, 405, origin);
  }
  if (!allowedOrigins.includes(origin)) {
    return new Response(JSON.stringify({ success: false, message: "Origin is not allowed." }), {
      status: 403,
      headers: { "Content-Type": "application/json" }
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const configuredSecretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  let serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (configuredSecretKeys) {
    try {
      const secretKeys = JSON.parse(configuredSecretKeys);
      if (typeof secretKeys.default === "string") serviceRoleKey = secretKeys.default;
    } catch {
      return jsonResponse({ success: false, message: "The storage service is not configured correctly." }, 503, origin);
    }
  }
  const web3FormsAccessKey = Deno.env.get("WEB3FORMS_ACCESS_KEY");
  if (!supabaseUrl || !serviceRoleKey || !web3FormsAccessKey) {
    return jsonResponse({ success: false, message: "The submission service is not configured." }, 503, origin);
  }

  const uploadedPaths: string[] = [];
  let supabaseClient: ReturnType<typeof createClient> | null = null;
  let emailAttempted = false;
  let emailResponseReceived = false;

  try {
    const form = await request.formData();
    if (getText(form, "botcheck", 200)) {
      return jsonResponse({ success: false, message: "The submission could not be verified." }, 400, origin);
    }

    if (getText(form, "submission-type", 40) === "401k-info-request") {
      const name = getText(form, "name", 160);
      const email = getText(form, "email", 254);
      const favoriteMusician = getText(form, "favorite-musician", 2000);
      const favoriteMusicGenre = getText(form, "favorite-music-genre", 2000);
      const musicianReason = getText(form, "musician-reason", 2000);
      const consent = getText(form, "data-processing-consent", 8);
      const retirementDuration = getText(form, "retirement-duration", 20);
      const onlineAccessStatus = getText(form, "online-access-status", 8);

      if (
        !name ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !favoriteMusician ||
        !favoriteMusicGenre ||
        !musicianReason ||
        consent !== "yes" ||
        !["not-retired", "under-1-year", "1-to-5-years", "over-5-years"].includes(retirementDuration) ||
        !["yes", "no", "unsure"].includes(onlineAccessStatus)
      ) {
        return jsonResponse({ success: false, message: "Check the required fields and consent." }, 400, origin);
      }

      const emailBody = new URLSearchParams({
        access_key: web3FormsAccessKey,
        subject: "401(k) information and music responses",
        from_name: "Information request",
        replyto: email,
        name,
        email,
        favorite_musician: favoriteMusician,
        favorite_music_genre: favoriteMusicGenre,
        musician_reason: musicianReason,
        retirement_duration: retirementDuration,
        online_access_status: onlineAccessStatus,
        request_type: "General 401(k) information and music responses; not an account application."
      });
      const emailResponse = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: emailBody
      });
      const emailResult = await emailResponse.json();
      if (!emailResponse.ok || emailResult.success !== true) {
        throw new Error("The email service did not accept the information request.");
      }

      return jsonResponse({ success: true }, 200, origin);
    }

    const fullName = getText(form, "full-name", 160);
    const phone = getText(form, "phone", 60);
    const email = getText(form, "email", 254);
    const idea = getText(form, "idea", 8000);
    const developmentStatus = getText(form, "development-status", 8);
    const amount = getText(form, "amount", 20);
    const investmentCase = getText(form, "investment-case", 5000);
    const consent = getText(form, "data-processing-consent", 8);

    if (
      !fullName || !phone || !idea || !investmentCase || consent !== "yes" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !["yes", "no"].includes(developmentStatus) ||
      !Number.isFinite(Number(amount)) || Number(amount) <= 0
    ) {
      return jsonResponse({ success: false, message: "Check the required fields." }, 400, origin);
    }

    const images = form.getAll("idea-images").filter((value): value is File => value instanceof File && value.size > 0);
    const totalImageBytes = images.reduce((total, file) => total + file.size, 0);
    if (
      images.length > maxImageCount ||
      totalImageBytes > maxTotalImageBytes ||
      images.some((file) => file.size > maxImageBytes || !allowedImageTypes.has(file.type))
    ) {
      return jsonResponse({ success: false, message: "Choose up to 5 supported images, each 5 MB or less and 7 MB total." }, 400, origin);
    }

    supabaseClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
    const storage = supabaseClient.storage.from(imageBucket);
    const applicationId = crypto.randomUUID();
    const imageLinks: string[] = [];

    for (const image of images) {
      const safeName = image.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "idea-image";
      const path = `${applicationId}/${crypto.randomUUID()}-${safeName}`;
      const upload = await storage.upload(path, image, { contentType: image.type, upsert: false });
      if (upload.error) throw new Error("Image upload failed.");
      uploadedPaths.push(path);

      const signed = await storage.createSignedUrl(path, signedUrlLifetimeSeconds);
      if (signed.error || !signed.data?.signedUrl) throw new Error("Could not create a private image link.");
      imageLinks.push(new URL(signed.data.signedUrl, supabaseUrl).toString());
    }

    const emailBody = new URLSearchParams({
      access_key: web3FormsAccessKey,
      subject: "New business idea application",
      from_name: "The Trump Royalties application",
      replyto: email,
      name: fullName,
      phone,
      email,
      development_status: developmentStatus,
      idea,
      requested_amount_usd: amount,
      investment_case: investmentCase,
      private_image_links: imageLinks.length ? imageLinks.join("\n") : "No images attached."
    });

    emailAttempted = true;
    const emailResponse = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: emailBody
    });
    emailResponseReceived = true;
    const emailResult = await emailResponse.json();
    if (!emailResponse.ok) {
      throw new Error("The email service returned an HTTP error.");
    }
    if (emailResult.success !== true) {
      throw new Error("The email service did not accept the application.");
    }

    return jsonResponse({ success: true }, 200, origin);
  } catch (error) {
    if (supabaseClient && uploadedPaths.length && (!emailAttempted || emailResponseReceived)) {
      const cleanup = await supabaseClient.storage.from(imageBucket).remove(uploadedPaths);
      if (cleanup.error) console.error("Unable to remove unsubmitted private images.");
    }
    console.error("Application submission failed:", error instanceof Error ? error.message : "Unknown error");
    return jsonResponse({ success: false, message: "The application could not be submitted. Please try again." }, 502, origin);
  }
});

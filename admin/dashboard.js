"use strict";

const $ = id => document.getElementById(id);
const notice = $("notice");
let currentArticles = [];
let currentBrands = [];
let currentVideos = [];
let currentSlides = [];
let currentSubscribers = [];
let formBusy = false;

function say(message, isError = false) {
    notice.textContent = message || "";
    notice.className = message ? "notice show" + (isError ? " error" : "") : "notice";
}
function formMessage(message, type = "") {
    $("articleFormMessage").textContent = message || "";
    $("articleFormMessage").className = "form-message" + (type ? " " + type : "");
}
function cell(value) {
    const td = document.createElement("td");
    td.textContent = value == null ? "" : String(value);
    return td;
}
function actionButton(label, handler, danger = false) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = danger ? "tiny danger" : "tiny";
    button.textContent = label;
    button.addEventListener("click", handler);
    return button;
}
function addAction(td, label, handler, danger = false) {
    td.appendChild(actionButton(label, handler, danger));
}
function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
}
function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value + "T12:00:00");
    return Number.isNaN(date.getTime()) ? String(value) :
        date.toLocaleDateString("en-IN");
}
function slugify(value) {
    return String(value || "").toLowerCase().normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
        .slice(0, 70) || "wheelwise-article";
}

/* These helpers use the signed-in Supabase session and remain protected by RLS. */
async function adminRest(table, query = "", method = "GET", payload = null) {
    await WheelWiseAPI.requireAdmin();
    const session = await WheelWiseAPI.getSession();
    if (!session || !session.access_token) throw new Error("Please sign in again.");
    const base = String(window.SUPABASE_URL || "").replace(/\/$/, "");
    const key = window.SUPABASE_PUBLISHABLE_KEY;
    if (!base || !key) throw new Error("Supabase configuration is missing.");
    const headers = {
        apikey: key,
        Authorization: "Bearer " + session.access_token,
        Accept: "application/json"
    };
    if (payload !== null) headers["Content-Type"] = "application/json";
    if (method === "POST" || method === "PATCH") headers.Prefer = "return=representation";
    const response = await fetch(base + "/rest/v1/" + table + query, {
        method, headers,
        body: payload === null ? undefined : JSON.stringify(payload),
        cache: "no-store"
    });
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
    if (!response.ok) {
        const detail = data && (data.message || data.details || data.hint) ?
            [data.message, data.details, data.hint].filter(Boolean).join(" ") : text;
        throw new Error("Supabase " + response.status + ": " + (detail || "Request failed."));
    }
    return data;
}
async function adminList(table, order = "created_at.desc") {
    const rows = await adminRest(table, "?select=*&order=" + encodeURIComponent(order));
    return Array.isArray(rows) ? rows : [];
}
async function adminSave(table, record, isNew) {
    const query = isNew ? "" : "?id=eq." + encodeURIComponent(record.id);
    const rows = await adminRest(table, query, isNew ? "POST" : "PATCH", record);
    return Array.isArray(rows) ? rows[0] : rows;
}
async function adminDelete(table, id) {
    await adminRest(table, "?id=eq." + encodeURIComponent(id), "DELETE");
}

async function guard() {
    const user = await WheelWiseAPI.requireAdmin();
    $("adminEmail").textContent = user.email || "Authorized admin";
}
function switchSection(name) {
    document.querySelectorAll(".section").forEach(section => section.hidden = true);
    const target = $(name + "Section");
    if (!target) return;
    target.hidden = false;
    document.querySelectorAll(".nav[data-section]").forEach(button =>
        button.classList.toggle("active", button.dataset.section === name));
    const titles = {
        overview: "Overview", articles: "Articles", brands: "Brands",
        videos: "YouTube Videos", slides: "Homepage Slider",
        newsletter: "Newsletter", messages: "Contact Messages"
    };
    $("pageTitle").textContent = titles[name] || name;
    say("");
    loadSection(name).catch(error => say(error.message, true));
}
async function loadSection(name) {
    if (name === "overview") {
        const [articles, brands, videos] = await Promise.all([
            WheelWiseAPI.loadAdminArticles(),
            adminList("brands", "name.asc"),
            adminList("videos", "created_at.desc")
        ]);
        currentArticles = articles;
        currentBrands = brands;
        currentVideos = videos;
        const published = articles.filter(item => item.status === "published").length;
        $("statsGrid").innerHTML = `
            <article class="stat"><small>Total articles</small><strong>${articles.length}</strong></article>
            <article class="stat"><small>Published</small><strong>${published}</strong></article>
            <article class="stat"><small>Brands</small><strong>${brands.length}</strong></article>
            <article class="stat"><small>YouTube videos</small><strong>${videos.length}</strong></article>`;
    } else if (name === "articles") {
        currentArticles = await WheelWiseAPI.loadAdminArticles();
        renderArticles();
    } else if (name === "brands") {
        currentBrands = await adminList("brands", "display_order.asc,name.asc");
        renderBrands();
    } else if (name === "videos") {
        currentVideos = await adminList("videos", "created_at.desc");
        renderVideos();
    } else if (name === "slides") {
        currentSlides = await adminList("homepage_slides", "display_order.asc,created_at.desc");
        renderSlides();
    } else if (name === "newsletter") {
        currentSubscribers = await adminList("newsletter_subscribers", "created_at.desc");
        const body = $("newsletterRows");
        body.replaceChildren();
        currentSubscribers.forEach(item => {
            const tr = document.createElement("tr");
            tr.append(cell(item.email), cell(item.status), cell(item.created_at ? new Date(item.created_at).toLocaleDateString() : ""));
            body.append(tr);
        });
    } else if (name === "messages") {
        const messages = await adminList("contact_messages", "created_at.desc");
        const body = $("messagesRows");
        body.replaceChildren();
        messages.forEach(item => {
            const tr = document.createElement("tr");
            tr.append(cell(item.name), cell(item.email), cell(item.message), cell(item.created_at ? new Date(item.created_at).toLocaleString() : ""));
            body.append(tr);
        });
    }
}

/* Article body is kept as HTML, but only safe formatting tags and safe URLs are retained. */
function cleanArticleHtml(source) {
    const parsed = new DOMParser().parseFromString(String(source || ""), "text/html");
    const allowed = new Set(["P", "H2", "H3", "H4", "UL", "OL", "LI", "STRONG", "B", "EM", "I", "A", "BLOCKQUOTE", "BR", "IMG"]);
    const container = document.createElement("div");
    function walk(from, to) {
        Array.from(from.childNodes).forEach(node => {
            if (node.nodeType === Node.TEXT_NODE) {
                to.appendChild(document.createTextNode(node.textContent));
                return;
            }
            if (node.nodeType !== Node.ELEMENT_NODE) return;
            const tag = node.tagName;
            if (!allowed.has(tag)) {
                walk(node, to);
                return;
            }
            const output = document.createElement(tag.toLowerCase());
            if (tag === "A") {
                try {
                    const url = new URL(node.getAttribute("href") || "");
                    if (url.protocol === "http:" || url.protocol === "https:") {
                        output.href = url.href;
                        output.target = "_blank";
                        output.rel = "noopener noreferrer";
                    }
                } catch (_) {}
            }
            if (tag === "IMG") {
                const safe = WheelWiseAPI.safeImageUrl(node.getAttribute("src"));
                if (!safe) return;
                output.src = safe;
                output.alt = (node.getAttribute("alt") || "Article image").slice(0, 180);
                output.loading = "lazy";
                to.appendChild(output);
                return;
            }
            walk(node, output);
            to.appendChild(output);
        });
    }
    walk(parsed.body, container);
    return container.innerHTML;
}
function updateImagePreview(value) {
    const preview = $("aImagePreview");
    const safe = WheelWiseAPI.safeImageUrl(value);
    preview.replaceChildren();
    if (!safe) {
        preview.textContent = "Image preview";
        return;
    }
    const image = document.createElement("img");
    image.src = safe;
    image.alt = "Featured image preview";
    image.onerror = () => { preview.textContent = "Image could not be loaded"; };
    preview.appendChild(image);
}
function resetArticleForm() {
    $("articleForm").reset();
    $("articleId").value = "";
    $("aDate").value = new Date().toISOString().slice(0, 10);
    $("aCategory").value = "New Launches";
    $("aReadTime").value = "3 min read";
    $("aStatus").value = "draft";
    $("aContent").innerHTML = "";
    $("aImagePreview").textContent = "Image preview";
    $("articleFormTitle").textContent = "New article";
    $("articleSaveStatus").textContent = "Not saved yet";
    $("saveArticleButton").textContent = "Save article";
    formMessage("");
}
function openArticleForm(article = null) {
    resetArticleForm();
    $("articleEditor").hidden = false;
    if (article) {
        $("articleFormTitle").textContent = "Edit article";
        $("saveArticleButton").textContent = "Update article";
        $("articleId").value = article.id || "";
        $("aTitle").value = article.title || "";
        $("aSlug").value = article.slug || slugify(article.title || "");
        $("aCategory").value = article.category || "New Launches";
        $("aBrand").value = article.brand || "";
        $("aDate").value = article.date || new Date().toISOString().slice(0, 10);
        $("aReadTime").value = article.readTime || "3 min read";
        $("aImage").value = article.image || "";
        $("aDescription").value = article.description || "";
        $("aContent").innerHTML = cleanArticleHtml(article.contentHtml || article.content || "");
        $("aStatus").value = article.status || "draft";
        $("aPopular").checked = !!article.popular;
        updateImagePreview(article.image || "");
    }
    $("articleEditor").scrollIntoView({ behavior: "smooth", block: "start" });
}
function renderArticles() {
    const body = $("articlesRows");
    const query = $("articleSearch").value.trim().toLowerCase();
    const status = $("statusFilter").value;
    const filtered = currentArticles.filter(article =>
        (!query || String(article.title || "").toLowerCase().includes(query)) &&
        (status === "all" || article.status === status)
    );
    body.replaceChildren();
    if (!filtered.length) {
        const tr = document.createElement("tr");
        const td = cell("No articles match this view. Create your first article.");
        td.colSpan = 4;
        td.className = "empty-cell";
        tr.append(td);
        body.append(tr);
        return;
    }
    filtered.forEach(article => {
        const tr = document.createElement("tr");
        const articleCell = document.createElement("td");
        const wrap = document.createElement("div");
        wrap.className = "article-cell";
        if (article.image && WheelWiseAPI.safeImageUrl(article.image)) {
            const img = document.createElement("img");
            img.src = WheelWiseAPI.safeImageUrl(article.image);
            img.alt = "";
            img.loading = "lazy";
            wrap.append(img);
        } else {
            const placeholder = document.createElement("span");
            placeholder.className = "thumb-placeholder";
            placeholder.textContent = "🚘";
            wrap.append(placeholder);
        }
        const details = document.createElement("span");
        const title = document.createElement("b");
        title.textContent = article.title || "Untitled";
        const category = document.createElement("small");
        category.textContent = article.category || "Uncategorised";
        details.append(title, category);
        wrap.append(details);
        articleCell.append(wrap);
        tr.append(articleCell, cell(formatDate(article.date)));
        const statusCell = document.createElement("td");
        const pill = document.createElement("span");
        pill.className = "status-pill " + (article.status === "published" ? "is-published" : "is-draft");
        pill.textContent = article.status || "draft";
        statusCell.append(pill);
        tr.append(statusCell);
        const actions = document.createElement("td");
        const actionWrap = document.createElement("div");
        actionWrap.className = "row-actions";
        actionWrap.append(
            actionButton("Edit", () => openArticleForm(article)),
            actionButton(article.status === "published" ? "Unpublish" : "Publish", async event => {
                event.currentTarget.disabled = true;
                try {
                    await WheelWiseAPI.saveArticle({ ...article, status: article.status === "published" ? "draft" : "published" }, false);
                    currentArticles = await WheelWiseAPI.loadAdminArticles();
                    renderArticles();
                    say("Article status updated.");
                } catch (error) { say(error.message, true); event.currentTarget.disabled = false; }
            }),
            actionButton("Delete", async event => {
                if (!confirm("Delete “" + (article.title || "this article") + "”? This cannot be undone.")) return;
                event.currentTarget.disabled = true;
                try {
                    await WheelWiseAPI.deleteArticle(article.id);
                    currentArticles = await WheelWiseAPI.loadAdminArticles();
                    renderArticles();
                    say("Article deleted.");
                } catch (error) { say(error.message, true); event.currentTarget.disabled = false; }
            }, true)
        );
        actions.append(actionWrap);
        tr.append(actions);
        body.append(tr);
    });
}
function collectArticle() {
    const title = $("aTitle").value.trim();
    const slug = $("aSlug").value.trim() || slugify(title);
    const description = $("aDescription").value.trim();
    const date = $("aDate").value;
    const rawImage = $("aImage").value.trim();
    const image = WheelWiseAPI.safeImageUrl(rawImage);
    const contentHtml = cleanArticleHtml($("aContent").innerHTML);
    if (!title) throw new Error("Please enter an article title.");
    if (!date) throw new Error("Please select the article date.");
    if (!description) throw new Error("Please enter a short description.");
    if (rawImage && !image) throw new Error("Featured image URL must begin with http:// or https://.");
    if (!contentHtml.replace(/<[^>]*>/g, "").trim() && !contentHtml.includes("<img")) {
        throw new Error("Please write the article content before saving.");
    }
    const id = $("articleId").value || slugify(title) + "-" + Date.now().toString(36);
    return {
        id, title, slug, category: $("aCategory").value, brand: $("aBrand").value.trim(),
        date, readTime: $("aReadTime").value, image, description, contentHtml,
        status: $("aStatus").value, popular: $("aPopular").checked
    };
}
async function uploadArticleImage(file, inline = false) {
    if (!file) return;
    formMessage("Uploading image…");
    try {
        const url = await WheelWiseAPI.uploadImage(file);
        if (inline) {
            $("aContent").focus();
            document.execCommand("insertHTML", false,
                '<p><img src="' + url.replace(/&/g, "&amp;").replace(/"/g, "&quot;") + '" alt="Article image"></p>');
        } else {
            $("aImage").value = url;
            updateImagePreview(url);
        }
        $("articleSaveStatus").textContent = "Image uploaded — save the article to keep it.";
        formMessage("Image uploaded successfully. Now save the article.", "success");
    } catch (error) {
        formMessage(error.message, "error");
    }
}
async function saveArticleForm(event) {
    event.preventDefault();
    if (formBusy) return;
    formBusy = true;
    $("saveArticleButton").disabled = true;
    try {
        const article = collectArticle();
const isNew = !$("articleId").value;

// Check whether the slug is already used by another article.
const existingSlugs = new Set(
    currentArticles
        .filter(item => String(item.id) !== String(article.id))
        .map(item => String(item.slug || "").toLowerCase())
);

const baseSlug = article.slug;
let uniqueSlug = baseSlug;
let suffix = 2;

while (existingSlugs.has(uniqueSlug.toLowerCase())) {
    uniqueSlug = baseSlug + "-" + suffix;
    suffix++;
}

// Save the unique slug in the article and editor.
article.slug = uniqueSlug;
$("aSlug").value = uniqueSlug;
$("aSlug").dataset.autoSlug = uniqueSlug;

await WheelWiseAPI.saveArticle(article, isNew);
        $("articleId").value = article.id;
        $("articleFormTitle").textContent = "Edit article";
        $("saveArticleButton").textContent = "Update article";
        $("articleSaveStatus").textContent = "Saved";
        formMessage(article.status === "published" ? "Article published successfully." : "Draft saved successfully.", "success");
        currentArticles = await WheelWiseAPI.loadAdminArticles();
        renderArticles();
    } catch (error) {
        formMessage(error.message, "error");
    } finally {
        formBusy = false;
        $("saveArticleButton").disabled = false;
    }
}

/* Other dashboard sections */
function renderBrands() {
    const body = $("brandsRows"); body.replaceChildren();
    currentBrands.forEach(brand => {
        const tr = document.createElement("tr");
        tr.append(cell(brand.name), cell(brand.slug), cell(brand.status));
        const td = document.createElement("td");
        addAction(td, "Edit", () => brandForm(brand));
        addAction(td, "Delete", async () => {
            if (!confirm("Delete this brand?")) return;
            try { await adminDelete("brands", brand.id); await loadSection("brands"); say("Brand deleted."); }
            catch (error) { say(error.message, true); }
        }, true);
        tr.append(td); body.append(tr);
    });
}
function slugifyText(value) {
    return String(value || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
async function brandForm(brand = {}) {
    const name = prompt("Brand name", brand.name || "");
    if (name === null || !name.trim()) return;
    const slug = prompt("URL slug", brand.slug || slugifyText(name));
    if (slug === null) return;
    const description = prompt("Short description", brand.description || "") || "";
    try {
        await adminSave("brands", {
            ...(brand.id ? { id: brand.id } : {}),
            name: name.trim(), slug: slugifyText(slug), description,
            status: "active", display_order: brand.display_order || 0
        }, !brand.id);
        await loadSection("brands"); say("Brand saved.");
    } catch (error) { say(error.message, true); }
}
function youtubeId(value) {
    try {
        const url = new URL(value);
        if (url.hostname.includes("youtu.be")) return url.pathname.slice(1).split("/")[0];
        if (url.hostname.includes("youtube.com")) return url.searchParams.get("v") || url.pathname.split("/embed/")[1]?.split("/")[0] || "";
    } catch (_) {}
    return "";
}
function renderVideos() {
    const body = $("videosRows"); body.replaceChildren();
    currentVideos.forEach(video => {
        const tr = document.createElement("tr");
        tr.append(cell(video.title), cell(video.category), cell(video.brand_name || ""), cell(video.status));
        const td = document.createElement("td");
        addAction(td, "Edit", () => videoForm(video));
        addAction(td, "Delete", async () => {
            if (!confirm("Delete this video?")) return;
            try { await adminDelete("videos", video.id); await loadSection("videos"); say("Video deleted."); }
            catch (error) { say(error.message, true); }
        }, true);
        tr.append(td); body.append(tr);
    });
}
async function videoForm(video = {}) {
    const title = prompt("Video title", video.title || "");
    if (title === null || !title.trim()) return;
    const url = prompt("YouTube URL", video.youtube_url || "");
    if (url === null) return;
    const id = youtubeId(url);
    if (!id) { alert("Please enter a valid YouTube video URL."); return; }
    const description = prompt("Description", video.description || "") || "";
    const category = prompt("Category (reviews / comparison / general)", video.category || "reviews") || "reviews";
    const brand_name = prompt("Brand name (optional)", video.brand_name || "") || "";
    try {
        await adminSave("videos", {
            ...(video.id ? { id: video.id } : {}),
            title: title.trim(), youtube_url: url.trim(), youtube_id: id,
            description, category, brand_name, status: "published",
            published_at: new Date().toISOString()
        }, !video.id);
        await loadSection("videos"); say("YouTube video saved.");
    } catch (error) { say(error.message, true); }
}
function renderSlides() {
    const body = $("slidesRows"); body.replaceChildren();
    currentSlides.forEach(slide => {
        const tr = document.createElement("tr");
        tr.append(cell(slide.title), cell(slide.vehicle_type), cell(slide.status));
        const td = document.createElement("td");
        addAction(td, "Edit", () => slideForm(slide));
        addAction(td, "Delete", async () => {
            if (!confirm("Delete this slide?")) return;
            try { await adminDelete("homepage_slides", slide.id); await loadSection("slides"); say("Slide deleted."); }
            catch (error) { say(error.message, true); }
        }, true);
        tr.append(td); body.append(tr);
    });
}
async function slideForm(slide = {}) {
    const title = prompt("Slide title", slide.title || "");
    if (title === null || !title.trim()) return;
    const image_url = prompt("Image URL (https://)", slide.image_url || "");
    if (image_url === null) return;
    const vehicle_type = prompt("Vehicle type: car or bike", slide.vehicle_type || "car") || "car";
    const link_url = prompt("Optional link URL", slide.link_url || "") || "";
    try {
        await adminSave("homepage_slides", {
            ...(slide.id ? { id: slide.id } : {}),
            title: title.trim(), image_url: image_url.trim(), vehicle_type,
            link_url, status: "active", display_order: slide.display_order || 0
        }, !slide.id);
        await loadSection("slides"); say("Homepage slide saved.");
    } catch (error) { say(error.message, true); }
}

$("newArticle").addEventListener("click", () => openArticleForm());
$("cancelArticle").addEventListener("click", () => {
    $("articleEditor").hidden = true;
    formMessage("");
});
$("articleForm").addEventListener("submit", saveArticleForm);
$("aImage").addEventListener("input", () => updateImagePreview($("aImage").value));

/*==========================slug code===========================================================*/
$("aTitle").addEventListener("input", () => {
    const slugField = $("aSlug");

    // Do not automatically change an existing article's slug.
    if ($("articleId").value) return;

    // Update automatically unless the user manually edited the slug.
    const previousAutoSlug = slugField.dataset.autoSlug || "";

    if (!slugField.value || slugField.value === previousAutoSlug) {
        slugField.value = $("aTitle").value.trim()
            ? slugify($("aTitle").value)
            : "";

        slugField.dataset.autoSlug = slugField.value;
    }
});

/*============================end code===============================*/
$("uploadFeaturedImage").addEventListener("click", () => {
    const file = $("aImageFile").files[0];
    if (!file) { formMessage("Choose an image file first.", "error"); return; }
    uploadArticleImage(file, false);
});
$("articleInsertImage").addEventListener("click", () => $("articleInlineImageFile").click());
$("articleInlineImageFile").addEventListener("change", event => uploadArticleImage(event.target.files[0], true));
document.querySelectorAll(".article-toolbar [data-command]").forEach(button => {
    button.addEventListener("click", () => {
        $("aContent").focus();
        document.execCommand(button.dataset.command, false, button.dataset.value || null);
    });
});
$("articleAddLink").addEventListener("click", () => {
    const value = prompt("Enter an http:// or https:// link:");
    if (!value) return;
    try {
        const url = new URL(value);
        if (!["http:", "https:"].includes(url.protocol)) throw new Error();
        $("aContent").focus();
        document.execCommand("createLink", false, url.href);
    } catch (_) { alert("Please enter a valid http:// or https:// URL."); }
});
$("articleSearch").addEventListener("input", renderArticles);
$("statusFilter").addEventListener("change", renderArticles);
$("addBrand").addEventListener("click", () => brandForm());
$("addVideo").addEventListener("click", () => videoForm());
$("addSlide").addEventListener("click", () => slideForm());
$("exportNewsletter").addEventListener("click", () => {
    const rows = [["email", "status", "created_at"], ...currentSubscribers.map(item => [item.email, item.status, item.created_at || ""])];
    const csv = rows.map(row => row.map(value => '"' + String(value ?? "").replace(/"/g, '""') + '"').join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = "wheelwise-newsletter-subscribers.csv";
    document.body.appendChild(link); link.click(); link.remove();
    URL.revokeObjectURL(url);
});
document.querySelectorAll(".nav[data-section]").forEach(button =>
    button.addEventListener("click", () => switchSection(button.dataset.section)));
$("logoutButton").addEventListener("click", async () => {
    try { await WheelWiseAPI.signOut(); } finally { location.replace("login.html"); }
});

(async function initializeDashboard() {
    try {
        await guard();
        const params = new URLSearchParams(location.search);
        const editId = params.get("edit");
        const isNew = params.get("new") === "1";
        if (editId || isNew) {
            switchSection("articles");
            if (editId) {
                currentArticles = await WheelWiseAPI.loadAdminArticles();
                const found = currentArticles.find(item => String(item.id) === editId);
                if (found) openArticleForm(found);
                else say("That article could not be found.", true);
            } else {
                openArticleForm();
            }
            history.replaceState(null, "", "dashboard.html#articles");
        } else {
            await loadSection("overview");
        }
    } catch (error) {
        console.error("WheelWise admin dashboard:", error);
        if (!/login|session|authorized/i.test(error.message)) say(error.message, true);
        else location.replace("login.html");
    }
})();

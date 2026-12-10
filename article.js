
/* =========================================================
   WHEELWISE ARTICLE PAGE
   Loads published articles using:
   1. Clean URL: /articles/article-slug
   2. Slug URL: article.html?slug=article-slug
   3. Old ID URL: article.html?id=article-id
   ========================================================= */

"use strict";

const loadingMessage = document.getElementById("articleLoading");
const notFoundMessage = document.getElementById("articleNotFound");
const articleContent = document.getElementById("articleContent");

function setArticleText(elementId, value) {
    const element = document.getElementById(elementId);
    if (element) element.textContent = value || "";
}

function formatArticleDate(dateString) {
    const date = new Date(String(dateString || "") + "T12:00:00");

    if (Number.isNaN(date.getTime())) {
        return dateString || "";
    }

    return date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric"
    });
}

/**
 * Rebuilds article HTML using a small safe tag allow-list.
 * Scripts, styles, event attributes, iframes and unsafe links are discarded.
 */
function appendSafeArticleNodes(sourceNode, destination) {
    const allowedTags = new Set([
        "P", "H2", "H3", "UL", "OL", "LI",
        "STRONG", "B", "EM", "I", "A", "BLOCKQUOTE", "BR", "IMG"
    ]);

    Array.from(sourceNode.childNodes).forEach(function (node) {
        if (node.nodeType === Node.TEXT_NODE) {
            destination.appendChild(document.createTextNode(node.textContent));
            return;
        }

        if (node.nodeType !== Node.ELEMENT_NODE) return;

        const tag = node.tagName.toUpperCase();

        if (!allowedTags.has(tag)) {
            appendSafeArticleNodes(node, destination);
            return;
        }

        const cleanElement = document.createElement(tag.toLowerCase());

        if (tag === "A") {
            const href = node.getAttribute("href") || "";

            try {
                const parsed = new URL(href, window.location.href);

                if (parsed.protocol === "https:" || parsed.protocol === "http:") {
                    cleanElement.href = parsed.href;
                    cleanElement.target = "_blank";
                    cleanElement.rel = "noopener noreferrer";
                }
            } catch (error) {
                // Keep link text but discard an invalid destination.
            }
        }

        if (tag === "IMG") {
            const imageUrl = WheelWiseAPI.safeImageUrl(node.getAttribute("src"));

            if (!imageUrl) return;

            cleanElement.src = imageUrl;
            cleanElement.alt = (node.getAttribute("alt") || "Article image").slice(0, 180);
            cleanElement.loading = "lazy";
            cleanElement.className = "article-inline-image";

            destination.appendChild(cleanElement);
            return;
        }

        appendSafeArticleNodes(node, cleanElement);
        destination.appendChild(cleanElement);
    });
}

function renderArticleBody(contentHtml, description) {
    const body = document.getElementById("articleBody");
    body.replaceChildren();

    if (typeof contentHtml === "string" && contentHtml.trim()) {
        const parsed = new DOMParser().parseFromString(contentHtml, "text/html");
        appendSafeArticleNodes(parsed.body, body);
    }

    if (!body.children.length && description) {
        const paragraph = document.createElement("p");
        paragraph.textContent = description;
        body.appendChild(paragraph);
    }

    if (!body.children.length) {
        const paragraph = document.createElement("p");
        paragraph.textContent = "Full article content will be added soon.";
        body.appendChild(paragraph);
    }
}

function showArticleError(message) {
    if (loadingMessage) loadingMessage.hidden = true;

    if (notFoundMessage) {
        notFoundMessage.hidden = false;

        const paragraph = notFoundMessage.querySelector("p");

        if (paragraph && message) {
            paragraph.textContent = message;
        }
    }
}

function displayArticle(article) {
    if (!article) {
        showArticleError("This article may not exist or may not be published.");
        document.title = "Article Not Found | WheelWise";
        return;
    }

    setArticleText("articleCategory", article.category);
    setArticleText("articleTitle", article.title);
    setArticleText("articleDate", formatArticleDate(article.date));
    setArticleText("articleReadTime", article.readTime);
    setArticleText("articleDescription", article.description);

    const image = document.getElementById("articleImage");
    const imageUrl = WheelWiseAPI.safeImageUrl(article.image);

    image.src = imageUrl;
    image.alt = article.title || "Car news";
    image.hidden = !imageUrl;

    image.onerror = function () {
        image.hidden = true;
    };

    renderArticleBody(article.contentHtml, article.description);

    document.title = (article.title || "Car News") + " | WheelWise";

    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
        canonical.href = article.slug
            ? window.location.origin + "/articles/" + encodeURIComponent(article.slug)
            : window.location.origin + "/article.html?id=" + encodeURIComponent(article.id);
    }

    const ogTitle = document.querySelector('meta[property="og:title"]');
    const ogDescription = document.querySelector('meta[property="og:description"]');
    const ogUrl = document.querySelector('meta[property="og:url"]');
    const ogImage = document.querySelector('meta[property="og:image"]');
    if (ogTitle) ogTitle.content = (article.title || "Car News") + " | WheelWise";
    if (ogDescription && article.description) ogDescription.content = article.description;
    if (ogUrl && canonical) ogUrl.content = canonical.href;
    if (ogImage && imageUrl) ogImage.content = imageUrl;

    const metaDescription = document.querySelector('meta[name="description"]');

    if (metaDescription && article.description) {
        metaDescription.content = article.description;
    }

    // Once the article is confirmed and loaded, expose its clean shareable URL.
    if (article.slug) {
        const cleanUrl = "/articles/" + encodeURIComponent(article.slug);
        if (window.location.pathname !== cleanUrl) {
            window.history.replaceState({}, "", cleanUrl);
        }
    }

    if (loadingMessage) loadingMessage.hidden = true;
    if (notFoundMessage) notFoundMessage.hidden = true;
    if (articleContent) articleContent.hidden = false;
}

/* =========================================================
   LOAD ARTICLE
   Supports clean URL, slug URL and old ID URL.
   ========================================================= */

function getArticleRoute() {
    const currentUrl = new URL(window.location.href);
    const queryId = currentUrl.searchParams.get("id");
    const querySlug = currentUrl.searchParams.get("slug");

    // Cloudflare Pages may preserve the clean path or expose the rewrite query.
    const cleanPathMatch = currentUrl.pathname.match(/^\/articles\/(.+?)\/?$/i);

    let pathSlug = "";
    if (cleanPathMatch && cleanPathMatch[1]) {
        try {
            pathSlug = decodeURIComponent(cleanPathMatch[1]);
        } catch (_) {
            pathSlug = cleanPathMatch[1];
        }
    }

    return {
        slug: String(querySlug || pathSlug || "").trim(),
        id: String(queryId || "").trim()
    };
}

async function loadArticle() {
    if (loadingMessage) loadingMessage.hidden = false;
    if (notFoundMessage) notFoundMessage.hidden = true;
    if (articleContent) articleContent.hidden = true;

    const route = getArticleRoute();

    if (!route.slug && !route.id) {
        showArticleError("This article link is incomplete. Please open the article again from All News.");
        console.error("WheelWise article route missing:", window.location.href);
        return;
    }

    try {
        let article = null;

        if (route.slug && typeof WheelWiseAPI.loadPublishedArticleBySlug === "function") {
            article = await WheelWiseAPI.loadPublishedArticleBySlug(route.slug);
        } else if (route.id && typeof WheelWiseAPI.loadPublishedArticleById === "function") {
            article = await WheelWiseAPI.loadPublishedArticleById(route.id);
        } else {
            // Backward compatibility with an older cached api.js.
            const articles = await WheelWiseAPI.loadArticles();
            article = articles.find(function (item) {
                return route.slug
                    ? String(item.slug || "") === route.slug
                    : String(item.id || "") === route.id;
            }) || null;
        }

        displayArticle(article);
    } catch (error) {
        showArticleError("Article could not be loaded. " + error.message);
        console.error("WheelWise article API:", error);
    }
}
loadArticle();

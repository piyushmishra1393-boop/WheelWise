"use strict";

const byId = (id) => document.getElementById(id);

function articleHref(article) {
    return article && article.slug
        ? "/article.html?slug=" + encodeURIComponent(article.slug)
        : "/article.html?id=" + encodeURIComponent(article && article.id != null ? article.id : "");
}

function makeCard(title, description, href, label) {
    const element = document.createElement("article");
    element.className = "content-card";
    element.tabIndex = 0;
    element.setAttribute("role", "link");
    element.style.cursor = "pointer";

    const heading = document.createElement("h2");
    const titleLink = document.createElement("a");
    titleLink.href = href;
    titleLink.textContent = title || "Untitled";
    heading.appendChild(titleLink);

    const paragraph = document.createElement("p");
    paragraph.textContent = description || "";

    const link = document.createElement("a");
    link.href = href;
    link.textContent = label || "Read more →";

    element.append(heading, paragraph, link);
    element.addEventListener("click", (event) => {
        if (event.target.closest("a, button")) return;
        window.location.href = href;
    });
    element.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
            if (event.target.closest("a, button")) return;
            event.preventDefault();
            window.location.href = href;
        }
    });
    return element;
}

function makeVideoCard(video) {
    const element = document.createElement("article");
    element.className = "content-card";

    const videoId = video.youtube_id;
    if (videoId) {
        const frame = document.createElement("iframe");
        frame.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(videoId);
        frame.title = video.title || "WheelWise video";
        frame.loading = "lazy";
        frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
        frame.allowFullscreen = true;
        element.appendChild(frame);
    }

    const heading = document.createElement("h2");
    heading.textContent = video.title || "Video";

    const description = document.createElement("p");
    description.textContent = video.description || "";

    element.append(heading, description);
    return element;
}

async function initBrands() {
    const grid = byId("brandGrid");
    if (!grid) return;

    try {
        const brands = await WheelWiseAPI.loadBrands();
        grid.replaceChildren();

        if (!brands.length) {
            grid.textContent = "No brands have been added yet.";
            return;
        }

        brands.forEach((brand) => {
            const href = "/brand.html?slug=" + encodeURIComponent(brand.slug || "");
            const element = document.createElement("article");
            element.className = "brand-directory-card";
            element.tabIndex = 0;
            element.setAttribute("role", "link");
            element.style.cursor = "pointer";

            const heading = document.createElement("h2");
            heading.textContent = brand.name || "Unnamed brand";

            const description = document.createElement("p");
            description.textContent = brand.description || "Explore stories and videos.";

            const link = document.createElement("a");
            link.href = href;
            link.textContent = "Explore brand →";

            element.append(heading, description, link);
            element.addEventListener("click", (event) => {
                if (event.target.closest("a, button")) return;
                window.location.href = href;
            });
            element.addEventListener("keydown", (event) => {
                if (event.key === "Enter" || event.key === " ") {
                    if (event.target.closest("a, button")) return;
                    event.preventDefault();
                    window.location.href = href;
                }
            });
            grid.appendChild(element);
        });
    } catch (error) {
        grid.textContent = "Brands could not be loaded. " + error.message;
        console.error("WheelWise brands:", error);
    }
}

async function initBrandPage() {
    const title = byId("brandTitle");
    const content = byId("brandContent");
    if (!title || !content) return;

    try {
        const slug = new URLSearchParams(window.location.search).get("slug");
        if (!slug) {
            title.textContent = "Brand not found";
            content.textContent = "No brand was specified.";
            return;
        }

        const brands = await WheelWiseAPI.loadBrands();
        const brand = brands.find((item) => item.slug === slug);

        if (!brand) {
            title.textContent = "Brand not found";
            content.textContent = "This brand may have been removed or is not currently available.";
            return;
        }

        title.textContent = brand.name || "Brand";
        byId("brandDescription").textContent = brand.description || "";

        // Update the profile's browser metadata once the brand record is known.
        document.title = (brand.name || "Brand") + " Articles & Videos | WheelWise";
        const brandDescription = brand.description ||
            "Explore the latest articles and videos about " + (brand.name || "this brand") + " on WheelWise.";
        const descriptionTag = document.querySelector('meta[name="description"]');
        if (descriptionTag) descriptionTag.content = brandDescription.slice(0, 300);
        const canonicalTag = document.querySelector('link[rel="canonical"]');
        const brandCanonical = window.location.origin + "/brand.html?slug=" + encodeURIComponent(brand.slug || slug);
        if (canonicalTag) canonicalTag.href = brandCanonical;
        const ogTitleTag = document.querySelector('meta[property="og:title"]');
        const ogDescriptionTag = document.querySelector('meta[property="og:description"]');
        const ogUrlTag = document.querySelector('meta[property="og:url"]');
        if (ogTitleTag) ogTitleTag.content = document.title;
        if (ogDescriptionTag) ogDescriptionTag.content = brandDescription.slice(0, 300);
        if (ogUrlTag) ogUrlTag.content = brandCanonical;

        let activeTab = "articles";

        async function renderTab() {
            content.replaceChildren();
            const status = document.createElement("p");
            status.textContent = "Loading " + activeTab + "…";
            content.appendChild(status);

            try {
                if (activeTab === "articles") {
                    const articles = await WheelWiseAPI.loadArticleSummaries();
                    const matching = articles.filter((article) =>
                        String(article.brand_id || "") === String(brand.id) ||
                        String(article.brand || "").toLowerCase() === String(brand.name || "").toLowerCase()
                    );

                    content.replaceChildren();
                    if (!matching.length) {
                        content.textContent = "No published articles for this brand yet.";
                        return;
                    }
                    matching.forEach((article) => {
                        content.appendChild(makeCard(
                            article.title,
                            article.description,
                            articleHref(article)
                        ));
                    });
                } else {
                    const videos = await WheelWiseAPI.loadVideos();
                    const matching = videos.filter((video) =>
                        String(video.brand_id || "") === String(brand.id) ||
                        String(video.brand_name || "").toLowerCase() === String(brand.name || "").toLowerCase()
                    );

                    content.replaceChildren();
                    if (!matching.length) {
                        content.textContent = "No published videos for this brand yet.";
                        return;
                    }
                    matching.forEach((video) => content.appendChild(makeVideoCard(video)));
                }
            } catch (error) {
                content.textContent = "Content could not be loaded. " + error.message;
                console.error("WheelWise brand content:", error);
            }
        }

        document.querySelectorAll("[data-tab]").forEach((button) => {
            button.addEventListener("click", () => {
                activeTab = button.dataset.tab;
                document.querySelectorAll("[data-tab]").forEach((item) =>
                    item.classList.toggle("active", item === button)
                );
                renderTab();
            });
        });

        await renderTab();
    } catch (error) {
        title.textContent = "Unable to load brand";
        content.textContent = error.message;
        console.error("WheelWise brand page:", error);
    }
}

async function initReviews() {
    const box = byId("videoGrid");
    const search = byId("videoSearch");
    if (!box || !search) return;

    try {
        const videos = await WheelWiseAPI.loadVideos("reviews");

        function render() {
            const query = search.value.trim().toLowerCase();
            const matching = videos.filter((video) =>
                [video.title, video.description, video.brand_name]
                    .join(" ").toLowerCase().includes(query)
            );

            box.replaceChildren();
            if (!matching.length) {
                box.textContent = "No matching review videos found.";
                return;
            }
            matching.forEach((video) => box.appendChild(makeVideoCard(video)));
        }

        render();
        search.addEventListener("input", render);
    } catch (error) {
        box.textContent = "Reviews could not be loaded. " + error.message;
        console.error("WheelWise reviews:", error);
    }
}

async function initCompare() {
    const box = byId("compareContent");
    if (!box) return;

    let activeTab = "articles";

    async function renderTab() {
        box.replaceChildren();
        box.textContent = "Loading " + activeTab + "…";

        try {
            if (activeTab === "articles") {
                const articles = await WheelWiseAPI.loadArticleSummaries();
                const matching = articles.filter((article) =>
                    String(article.category || "").toLowerCase().includes("comparison")
                );

                box.replaceChildren();
                if (!matching.length) {
                    box.textContent = "No comparison articles published yet.";
                    return;
                }
                matching.forEach((article) => box.appendChild(makeCard(
                    article.title, article.description, articleHref(article)
                )));
            } else {
                const videos = await WheelWiseAPI.loadVideos("comparison");
                box.replaceChildren();
                if (!videos.length) {
                    box.textContent = "No comparison videos published yet.";
                    return;
                }
                videos.forEach((video) => box.appendChild(makeVideoCard(video)));
            }
        } catch (error) {
            box.textContent = "Comparison content could not be loaded. " + error.message;
            console.error("WheelWise compare:", error);
        }
    }

    document.querySelectorAll("[data-tab]").forEach((button) => {
        button.addEventListener("click", () => {
            activeTab = button.dataset.tab;
            document.querySelectorAll("[data-tab]").forEach((item) =>
                item.classList.toggle("active", item === button)
            );
            renderTab();
        });
    });

    await renderTab();
}

async function initHomeBrands() {
    const grid = byId("homeBrandGrid");
    if (!grid) return;

    try {
        const brands = await WheelWiseAPI.loadBrands();
        grid.replaceChildren();

        if (!brands.length) {
            grid.textContent = "No brands have been added yet.";
            return;
        }

        brands.forEach((brand) => {
            const link = document.createElement("a");
            link.className = "brand-card";
            link.href = "/brand.html?slug=" + encodeURIComponent(brand.slug || "");

            const mark = document.createElement("strong");
            mark.textContent = (brand.name || "W").trim().charAt(0).toUpperCase();

            const name = document.createElement("span");
            name.textContent = brand.name || "Brand";

            link.append(mark, name);
            grid.appendChild(link);
        });
    } catch (error) {
        grid.textContent = "Brands could not be loaded. " + error.message;
        console.error("WheelWise homepage brands:", error);
    }
}

async function initHomeSlides() {
    const slider = byId("heroSlider");
    if (!slider) return;

    try {
        const rows = await WheelWiseAPI.loadHomepageSlides();
        if (!rows.length) return;

        slider.replaceChildren();
        rows.forEach((row, index) => {
            const slide = document.createElement("div");
            slide.className = "hero-slide" + (index === 0 ? " active" : "");

            const image = document.createElement("img");
            image.src = WheelWiseAPI.safeImageUrl(row.image_url);
            image.alt = row.title || "WheelWise vehicle";
            image.loading = "lazy";

            const label = document.createElement("div");
            label.className = "hero-image-text";
            label.textContent = row.title || "Explore the road";

            slide.append(image, label);
            slider.appendChild(slide);
        });

        const dotsWrap = document.querySelector(".slider-dots");
        let active = 0;

        function showSlide(index) {
            const slides = slider.querySelectorAll(".hero-slide");
            const dots = dotsWrap ? dotsWrap.querySelectorAll(".dot") : [];
            if (!slides.length) return;

            active = (index + slides.length) % slides.length;
            slides.forEach((slide, i) => slide.classList.toggle("active", i === active));
            dots.forEach((dot, i) => dot.classList.toggle("active", i === active));
        }

        if (dotsWrap) {
            dotsWrap.replaceChildren();
            rows.forEach((row, index) => {
                const dot = document.createElement("button");
                dot.className = "dot" + (index === 0 ? " active" : "");
                dot.type = "button";
                dot.setAttribute("aria-label", "Show slide " + (index + 1));
                dot.addEventListener("click", () => showSlide(index));
                dotsWrap.appendChild(dot);
            });
        }

        if (rows.length > 1) {
            window.setInterval(() => showSlide(active + 1), 5000);
        }
    } catch (error) {
        console.warn("Homepage slides:", error);
    }
}

(async function initializeLibraryPages() {
    const tasks = [];

    if (byId("homeBrandGrid")) tasks.push(initHomeBrands());
    if (byId("heroSlider")) tasks.push(initHomeSlides());
    if (byId("brandGrid")) tasks.push(initBrands());
    if (byId("brandTitle")) tasks.push(initBrandPage());
    if (byId("videoGrid")) tasks.push(initReviews());
    if (byId("compareContent")) tasks.push(initCompare());

    await Promise.allSettled(tasks);
})();

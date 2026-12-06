WHEELWISE ADMIN DASHBOARD — INTEGRATED ARTICLES EDITOR

WHAT THIS PACKAGE CHANGES
- Keeps the current Admin Studio Overview and the other sections.
- Removes the separate Full Article Editor navigation item.
- Moves the full article writing experience into the Articles page.
- New Article opens the inline form on the Articles page.
- Existing Edit actions reopen the same form with the saved article.
- Article body HTML is loaded into a rich-text editing area instead of being shown as raw HTML text.
- Featured image upload stores the returned Supabase Storage URL in the article's `image` field.
- The article body is saved in `contentHtml`.
- Adds search, status filtering, publish/unpublish and delete actions.
- Old editor.html links redirect into the integrated Articles form.

INSTALL
1. Make a backup copy of your current website folder.
2. Extract this ZIP.
3. Copy the files inside this ZIP into your existing `admin` folder and allow replacement.
4. Do NOT replace or delete the root `api.js`, `api-config.js`, `theme.js`, or `theme.css`.
5. Keep the root API configuration and Supabase files in their current locations.
6. Open the hosted admin dashboard and test with an existing draft first.

IMPORTANT
- This package was checked against the two uploaded admin ZIPs and the API implementation available in the project context.
- The actual Supabase project, RLS policies, table schema, and Storage bucket cannot be live-tested from this ZIP build.
- The Articles editor uses the existing WheelWiseAPI methods: requireAdmin, loadAdminArticles, saveArticle, deleteArticle, uploadImage and safeImageUrl.
- Other data sections use authenticated Supabase REST requests and still depend on the corresponding tables/policies existing in your Supabase project.
- Do not disable Row Level Security to resolve an error. Share the exact error if Supabase rejects an action.

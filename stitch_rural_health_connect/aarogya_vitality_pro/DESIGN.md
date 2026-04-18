# Design System Specification: Editorial Vitality

## 1. Overview & Creative North Star: "The Grounded Healer"
This design system rejects the clinical coldness of traditional healthcare platforms in favor of **"The Grounded Healer."** Our North Star is a digital experience that feels like a high-end editorial journal—one that balances the authoritative weight of medical expertise with the warmth of human empathy. 

To achieve this, we move beyond "template" layouts. We utilize **intentional asymmetry**, where large-scale editorial photography breaks the grid, and **tonal layering**, where depth is communicated through color shifts rather than harsh lines. The goal is a sophisticated, "Bento-style" modularity that feels organic and breathing, rather than rigid and boxed-in.

---

## 2. Color Philosophy: Beyond the White Box
We avoid "pure white" and "pure black" to maintain a sophisticated, soft-touch aesthetic. Surfaces are treated as physical materials—clay, paper, and glass—that interact with light.

### The Palette
*   **Primary Anchor:** `primary` (#005235) and `primary_container` (#1F6B4A). Use these to establish authority.
*   **The Earthy Spark:** `tertiary` (#753401). Use this rust tone sparingly for critical highlights, health alerts, or "Call to Action" elements that require emotional urgency.
*   **Tonal Neutrals:** Use `surface_container_low` (#f2f4f0) and `surface_variant` (#e1e3df) to create a sense of environmental warmth.

### The Rules of Engagement
*   **The "No-Line" Rule:** 1px solid borders are strictly prohibited for sectioning. Boundaries must be defined solely through background shifts. For example, a `surface_container_lowest` card should sit atop a `surface_container_low` section.
*   **Signature Textures:** Use subtle linear gradients for hero backgrounds, transitioning from `primary` (#005235) to `primary_container` (#1F6B4A) at a 135-degree angle. This adds "visual soul" and prevents the interface from feeling flat.
*   **Glassmorphism:** For floating navigation or modal overlays, use `surface` colors at 80% opacity with a `24px` backdrop blur. This ensures the rich, rural Indian photography "bleeds through" the UI, maintaining a connection to the real-world context.

---

## 3. Typography: The Editorial Voice
We utilize **Inter** not as a system font, but as a typographic tool for clarity and prestige.

| Token | Size | Weight | Line Height | Use Case |
| :--- | :--- | :--- | :--- | :--- |
| `display-lg` | 3.5rem | 700 (Bold) | 1.1 | Hero statements, patient impact numbers. |
| `headline-md` | 1.75rem | 600 (Semi-Bold) | 1.2 | Section headers in Bento grids. |
| `title-lg` | 1.375rem | 500 (Medium) | 1.4 | Card titles, vital sign labels. |
| `body-lg` | 1rem | 400 (Regular) | 1.6 | Editorial content, doctor notes. |
| `label-md` | 0.75rem | 600 (Semi-Bold) | 1.2 | Metadata, status tags (all-caps optional). |

**Editorial Note:** Always prioritize generous line-heights (1.6 for body) to ensure readability for diverse demographics and to convey a sense of calm, unhurried professionalism.

---

## 4. Elevation & Depth: Tonal Layering
In this system, depth is a result of light and material, not artificial dropshadows.

*   **The Layering Principle:** Stack containers using the surface tiers.
    *   *Base:* `background` (#f8faf6)
    *   *Section:* `surface_container_low` (#f2f4f0)
    *   *Component:* `surface_container_lowest` (#ffffff)
*   **Ambient Shadows:** If a floating element (like a FAB or Pop-over) requires a shadow, use a diffuse spread: `box-shadow: 0 12px 40px rgba(31, 107, 74, 0.06)`. Note the use of a deep green tint in the shadow rather than gray.
*   **The "Ghost Border":** If accessibility requires a stroke, use `outline_variant` at 15% opacity. Never use high-contrast outlines.

---

## 5. Signature Components

### Bento Cards
*   **Radius:** `xl` (1.5rem / 24px) for outer containers; `lg` (1rem / 16px) for inner nested items.
*   **Styling:** Use `surface_container_high` with no border.
*   **Content:** Combine high-fidelity photography with `display-sm` type to create a magazine-like feel.

### Action Buttons
*   **Primary:** `primary` background with `on_primary` text. Apply a subtle 2px inner-shadow (lighter green) on the top edge to give a "pressed" tactile feel.
*   **Highlight:** `tertiary_container` (#934b19) for high-impact healthcare alerts.

### Vitality Lists
*   **Separation:** Forbid the use of divider lines. Use `16px` of vertical whitespace or a shift to `surface_container_lowest` on hover/active states.
*   **Iconography:** Use thick-stroke (2pt) custom icons in `primary` color, encased in a `secondary_fixed` circular background.

### Editorial Imagery
*   **Treatment:** Photos of rural India should be high-contrast and authentic. Use `16px` rounded corners. Apply a subtle `primary_container` color overlay at 5% to unify the photography with the brand colors.

---

## 6. Do’s and Don’ts

### Do
*   **Do** use asymmetrical layouts where text overlaps the edges of photos.
*   **Do** use the `tertiary` rust color for "Positive Urgency" (e.g., "Schedule Follow-up").
*   **Do** embrace negative space. If a layout feels "full," increase the padding by 1.5x.

### Don't
*   **Don't** use standard "Web Blue" for links. Use `primary`.
*   **Don't** use 100% opaque borders. They break the editorial flow.
*   **Don't** use stock photography that looks "staged." If it doesn't look like a real healthcare worker in India, don't use it.
*   **Don't** use "Card Shadows" as a default. Use tonal background shifts instead.
# KalaSetu – Connecting Craft, Culture and Commerce

A demo marketplace for the hackathon problem statement **"Digital Product Showcase and Revenue Generation for Artisans."**
Plain HTML, CSS and vanilla JavaScript. No build step, no API keys, no paid services.

> All artisans, products, stories and orders are **fictional demo data**. Checkout is a **demo**: no payment is processed and no card details are collected.

## 1. Problem, users and value

**Problem.** Artisans in small towns can make beautiful work but often struggle with onboarding to online shops, writing and photographing listings, communicating the story behind their craft, and maintaining a shop with limited digital skills.

**Target users.**
- Artisans with little technical experience, often working from a phone.
- Buyers who want authentic handmade products and care about who made them.

**Value proposition.** KalaSetu is an integrated, accessible experience: a three-step guided Seller Studio (profile, product, listings) with live preview, multi-photo uploads and Hindi/English instructions, combined with a buyer marketplace that puts the craft story and maker front and centre. Existing platforms such as Amazon Karigar, IndiaHandmade and ITSY also serve artisans; KalaSetu's focus is on simplicity of onboarding and storytelling, not on claiming other platforms lack features.

## 2. Folder structure

```text
KalaSetu/
├── index.html      page shell: header, footer, script loading
├── style.css       design system and responsive layout
├── script.js       router, buyer flow, Seller Studio, storage
├── products.js     sample data (9 demo artisans, 18 products, 6 categories)
├── assets/
│   └── images/     your photographs go here (see section 4)
├── README.md
└── .gitignore
```

## 3. Run in VS Code

1. Install VS Code and the **Live Server** extension.
2. Open the `KalaSetu` folder (File > Open Folder).
3. Right-click `index.html` and choose **Open with Live Server**.
4. Or, without an extension, run `python3 -m http.server 8000` in the folder and open http://localhost:8000.

Opening `index.html` directly with a double-click also works, but a local server is recommended.

## 4. Product images (important)

The code expects photographs at the paths below. **Any missing file automatically shows a coloured placeholder**, so the site never breaks, but the front page looks best with real photos.

| Purpose | File names in `assets/images/` |
|---|---|
| Hero banner (wide, about 1800×900) | `hero.jpg` |
| Category tiles (portrait 4:5) | `cat-jewellery.jpg`, `cat-textiles.jpg`, `cat-pottery.jpg`, `cat-art.jpg`, `cat-decor.jpg`, `cat-wood.jpg` |
| Artisan portraits or workshop (4:3) | `artisan-s1.jpg` … `artisan-s9.jpg` |
| Product photos (square, about 1000×1000) | `p1-1.jpg`, `p1-2.jpg`, … `p18-1.jpg`, `p18-2.jpg` |

Product-to-file mapping (see `products.js` for names): p1–p4 jewellery, p5–p8 textiles, p9–p11 pottery, p12–p13 art, p14–p16 décor, p17–p18 woodcraft.

**Replacing images:** copy your own photographs into `assets/images/` using the same file names, or edit the `images` array of a product in `products.js` to point at different paths.

**Where to find photos legally.** Use your own photographs where possible. Otherwise search free-licence libraries such as Unsplash, Pexels or Wikimedia Commons for the specific craft (e.g. "Madhubani painting", "ikat saree", "lac bangles"), check each licence, and record attribution below. Only use photos that actually show the product described. Do not use photos of real artisans for the fictional demo profiles without their permission.

### Image credits
_Add one line per image you use: file name, author, source link, licence._

## 5. Features

- **Buyer:** search (product, craft, artisan, town), category and price filters, sorting, product gallery and craft story, cart with quantity limits, demo checkout with validation, order confirmation, order history, favourites, empty and loading states.
- **Seller Studio:** profile with photo, add/edit/delete products, 1–3 photos with preview, remove and main-photo selection, live product-card preview, dashboard (products, units, demo orders, estimated sales), English/Hindi for navigation and key instructions.
- **Low bandwidth:** uploads are limited to 5 MB per photo and resized to at most 900 px (JPEG) in the browser before storing.
- **Storage:** localStorage for cart, orders, favourites, profile and listings; **IndexedDB** for uploaded images. "Reset all demo data" is at the bottom of Seller Studio.
- **Accessibility:** labelled fields, keyboard-friendly controls, skip link, visible focus, reduced-motion support.

Note: data lives in each visitor's own browser, so products published by one person are not visible to others. See section 7 for the upgrade path.

## 6. Upload to GitHub and deploy with GitHub Pages

```bash
cd KalaSetu
git init
git add .
git commit -m "KalaSetu demo"
git branch -M main
git remote add origin https://github.com/<your-username>/KalaSetu.git
git push -u origin main
```

Then on GitHub: **Settings > Pages > Build and deployment > Source: Deploy from a branch > Branch: `main` / `/ (root)` > Save.** After a minute your site is live at `https://<your-username>.github.io/KalaSetu/`.

All paths are relative, so the site works from a sub-folder URL. Remember to commit your images in `assets/images/`.

## 7. Database structure and upgrade to a real multi-user marketplace

The local demo mirrors a simple relational model, so moving to a shared backend such as **Supabase** (Postgres, Auth, Storage) or Firebase is straightforward.

| Table | Key columns |
|---|---|
| `profiles` | `id` (= auth user id), `name`, `shop`, `town`, `state`, `category`, `craft`, `bio`, `photo_path`, `created_at` |
| `products` | `id`, `seller_id` → profiles, `name`, `category`, `price_inr`, `stock`, `material`, `craft`, `description`, `story`, `featured`, `created_at` |
| `product_images` | `id`, `product_id` → products, `path`, `position` (0 = main) |
| `orders` | `id`, `buyer_id`, `customer_name`, `phone`, `address`, `city`, `state`, `pin`, `total_inr`, `status`, `created_at` |
| `order_items` | `id`, `order_id`, `product_id`, `seller_id`, `name`, `price_inr`, `qty` |
| `favourites` | `buyer_id`, `product_id` |

Images go into a storage bucket (`product-images`), with the path saved in `product_images.path`.

**Upgrade steps**
1. Create a free Supabase project, create the tables above, and create a public-read storage bucket.
2. Enable **Row Level Security** on every table. Policies: anyone can read `products`, `product_images` and `profiles`; only the owner (`auth.uid() = seller_id`) can insert, update or delete their products and images; buyers can read only their own orders; sellers can read order items where `seller_id = auth.uid()`.
3. Enable Auth (email OTP or phone OTP suits artisans without passwords).
4. In `script.js`, replace the `LS`/`save` calls and `idbPut` with Supabase calls (`supabase.from('products')...`, `supabase.storage.from('product-images').upload(...)`), and decrement stock with a database function so two buyers cannot oversell.
5. Configuration values needed: `SUPABASE_URL` and the **anon (public) key**. The anon key is designed to be public only because RLS protects the data. Never put the `service_role` key in front-end code. Keep any other secrets in environment variables on a server or edge function, and keep local config files in `.gitignore`.
6. For payments, add a hosted provider such as Razorpay Checkout via a server-side or edge function that creates orders and verifies signatures. For delivery, integrate a courier aggregator API later. Both are future work and not part of this demo.

## 8. Hackathon demo script (about 3 minutes)

1. **Problem (20 s).** "Artisans make great work but onboarding, photos and storytelling online are hard."
2. **Artisan flow (80 s).** Open **Seller Studio**. Switch language to Hindi to show the guided instructions, then back. Fill Step 1 and save. In Step 2, enter a product, upload two photos from a phone or laptop, set the main photo, and watch the **live preview** update. Show a validation message by leaving a field empty, then publish. Point to the dashboard stat updating.
3. **Buyer flow (80 s).** Open **Explore Crafts**. Search the artisan's town, filter by category, sort by price. Open the new product: gallery, craft story, artisan box. Add to cart, change quantity, checkout with demo details, show confirmation and **My Orders**.
4. **Close the loop (20 s).** Return to Seller Studio: demo orders and estimated sales increased. Say: "Today this runs in the browser. The database design above makes shared inventory, payments and delivery a natural next step."

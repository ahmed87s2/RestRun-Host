import { Component, HostListener, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

interface ProductShot {
  title: string;
  caption: string;
  src: string;
  tag: string;
}

interface FeatureCategory {
  id: string;
  label: string;
  badge: string;
  headline: string;
  summary: string;
  highlights: string[];
  shots: ProductShot[];
}

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule],
  selector: 'app-marketing-home',
  template: `
    <!-- HERO -->
    <section class="hero-wrap">
      <div class="hero-inner">
        <span class="eyebrow">All-in-One Cloud POS &amp; Business Operating System · From R399/mo</span>
        <h1>
          Run Your Entire Business From One
          <span class="accent">Fast, Modular</span> Platform
        </h1>
        <p class="hero-lead">
          Built for restaurants, cafés, bakeries, takeaways, retail shops, and multi-branch brands.
          Launch on your own domain with high-speed POS, orders, inventory, and day-closure reports —
          then unlock Kitchen Display (KDS), Digital Menu Boards, Double-Entry Accounting,
          Uber Eats, Uber Direct, Yoco, PayFast, and branded Android &amp; iOS apps anytime with zero redeploys.
        </p>

        <div class="hero-cta">
          <a routerLink="/pricing" role="button" class="cta-primary">Build Your Plan &amp; Pricing</a>
          <a routerLink="/book-demo" role="button" class="secondary">Book a Demo</a>
          <a routerLink="/subscribe" role="button" class="secondary">Start Online Onboarding</a>
          <a href="#showcase" class="tour-link">Explore Live Screenshots ↓</a>
        </div>

        <div class="trust-bar">
          <span>Your Own Domain &amp; Branding</span>
          <span>Multi-Branch Ready</span>
          <span>English &amp; Arabic (EN / عربي)</span>
          <span>ESC/POS Thermal &amp; KOT Printing</span>
          <span>Instant Add-on Activation</span>
        </div>

        <!-- HERO INTERACTIVE PREVIEW -->
        <div class="hero-preview">
          <div class="preview-tabs" role="tablist" aria-label="Hero product preview">
            @for (shot of heroShots; track shot.src; let i = $index) {
              <button
                type="button"
                role="tab"
                class="preview-tab"
                [class.active]="activeHeroIndex() === i"
                (click)="activeHeroIndex.set(i)"
              >
                {{ shot.title }}
              </button>
            }
          </div>

          <div class="browser-frame" (click)="openLightbox(heroShots[activeHeroIndex()])">
            <div class="browser-bar">
              <span class="dot red"></span>
              <span class="dot amber"></span>
              <span class="dot green"></span>
              <span class="browser-url">https://your-business.com/{{ heroShots[activeHeroIndex()].tag }}</span>
              <span class="zoom-hint">Click to zoom</span>
            </div>
            <img
              [src]="heroShots[activeHeroIndex()].src"
              [alt]="heroShots[activeHeroIndex()].title"
              loading="eager"
              class="frame-img"
            />
          </div>
          <p class="hero-caption">{{ heroShots[activeHeroIndex()].caption }}</p>
        </div>
      </div>
    </section>

    <!-- METRICS / VALUE STRIP -->
    <section class="stats-strip">
      <div class="stats-grid">
        <div class="stat">
          <strong>R399<span>/mo</span></strong>
          <small>Affordable Core POS Entry</small>
        </div>
        <div class="stat">
          <strong>11+</strong>
          <small>Plug-and-Play Modular Add-ons</small>
        </div>
        <div class="stat">
          <strong>100%</strong>
          <small>White-Label Brand &amp; Domain</small>
        </div>
        <div class="stat">
          <strong>0</strong>
          <small>Redeploys Needed to Upgrade</small>
        </div>
      </div>
    </section>

    <!-- PARTNER & ECOSYSTEM LOGO STRIP -->
    <section class="partners-strip" aria-label="Integrated partners">
      <div class="partners-inner">
        <span class="partners-label">Ready-to-Enable Integrations</span>
        <div class="partner-logos">
          <div class="partner-badge" title="Uber Eats">
            <img src="assets/images/integrations/ubereats.svg" alt="Uber Eats" loading="lazy" />
          </div>
          <div class="partner-badge dark-badge" title="Uber Direct">
            <img src="assets/images/integrations/uber-direct.webp" alt="Uber Direct" loading="lazy" />
          </div>
          <div class="partner-badge" title="Yoco">
            <img src="assets/images/integrations/yoco.png" alt="Yoco" loading="lazy" />
          </div>
          <div class="partner-badge" title="PayFast">
            <img src="assets/images/integrations/payfast.svg" alt="PayFast" loading="lazy" />
          </div>
        </div>
      </div>
    </section>

    <!-- INTERACTIVE DEEP FEATURE SHOWCASE -->
    <section id="showcase" class="section">
      <div class="section-head">
        <span class="section-kicker">Inside RestRun</span>
        <h2>Every Module Working Together in Real Time</h2>
        <p>Click any module below to explore real screenshots from the live RestRun platform.</p>
      </div>

      <div class="cat-tabs" role="tablist">
        @for (cat of categories; track cat.id) {
          <button
            type="button"
            role="tab"
            class="cat-tab"
            [class.active]="activeCategoryId() === cat.id"
            (click)="selectCategory(cat.id)"
          >
            {{ cat.label }}
          </button>
        }
      </div>

      @if (activeCategory(); as cat) {
        <div class="showcase-panel">
          <div class="showcase-copy">
            <span class="module-badge">{{ cat.badge }}</span>
            <h3>{{ cat.headline }}</h3>
            <p class="muted">{{ cat.summary }}</p>

            <ul class="check-list">
              @for (item of cat.highlights; track item) {
                <li>{{ item }}</li>
              }
            </ul>

            <div class="showcase-actions">
              <a routerLink="/pricing" role="button">See Pricing for This Module</a>
            </div>
          </div>

          <div class="showcase-media">
            <div class="browser-frame" (click)="openLightbox(activeShot())">
              <div class="browser-bar">
                <span class="dot red"></span>
                <span class="dot amber"></span>
                <span class="dot green"></span>
                <span class="browser-url">{{ activeShot().title }}</span>
                <span class="zoom-hint">Click to zoom</span>
              </div>
              <img
                [src]="activeShot().src"
                [alt]="activeShot().title"
                loading="lazy"
                class="frame-img"
              />
            </div>
            <p class="shot-caption">{{ activeShot().caption }}</p>

            @if (cat.shots.length > 1) {
              <div class="thumb-strip">
                @for (s of cat.shots; track s.src; let i = $index) {
                <button
                  type="button"
                  class="thumb-btn surface-btn"
                  [class.active]="activeShotIndex() === i"
                  (click)="activeShotIndex.set(i)"
                >
                    <img [src]="s.src" [alt]="s.title" loading="lazy" />
                    <span>{{ s.title }}</span>
                  </button>
                }
              </div>
            }
          </div>
        </div>
      }
    </section>

    <!-- VISUAL SPOTLIGHT CARDS (KEY WORKFLOWS) -->
    <section class="section alt-surface">
      <div class="section-head">
        <span class="section-kicker">Designed for Speed</span>
        <h2>From Front-of-House to Back-Office Financials</h2>
        <p>Eliminate disconnected spreadsheets and third-party tools with unified counter, operations, and finance workflows.</p>
      </div>

      <div class="spotlight-grid">
        <article class="spotlight-card">
          <img src="assets/images/screenshots/menu-board.png" alt="Digital Menu Board" loading="lazy" (click)="openLightboxByPath('assets/images/screenshots/menu-board.png', 'Digital TV Menu Boards', 'Auto-synced live TV menu displays with prices, variants, and real-time out-of-stock hiding.')" />
          <div class="spotlight-body">
            <span class="tag">QR &amp; Menu Boards</span>
            <h3>Live TV Digital Menu Boards</h3>
            <p>Update a price or hide an out-of-stock dish once in RestRun and every TV menu screen, QR menu, and POS terminal updates automatically.</p>
          </div>
        </article>

        <article class="spotlight-card">
          <img src="assets/images/screenshots/kitchen-forecast.png" alt="Kitchen Forecast" loading="lazy" (click)="openLightboxByPath('assets/images/screenshots/kitchen-forecast.png', 'Kitchen Demand Forecasting', 'Anticipate rush-hour dish prep volumes before orders hit the pass.')" />
          <div class="spotlight-body">
            <span class="tag">Kitchen Intelligence</span>
            <h3>KDS &amp; Kitchen Forecasting</h3>
            <p>Keep chefs ahead of dinner rush with live Kanban tickets, 10m/20m delay alerts, and demand forecasting based on your real order velocity.</p>
          </div>
        </article>

        <article class="spotlight-card">
          <img src="assets/images/screenshots/accounting.png" alt="Built-in Business Accounting" loading="lazy" (click)="openLightboxByPath('assets/images/screenshots/accounting.png', 'Built-in Double-Entry Accounting', 'Automated sales journals, chart of accounts, bank accounts, trial balance, and P&L statements.')" />
          <div class="spotlight-body">
            <span class="tag">Accounting Suite</span>
            <h3>Automated Double-Entry Accounting</h3>
            <p>Every order, purchase order, and day closure posts cleanly into your Chart of Accounts, Journal Entries, Bank Reconciliation, and Trial Balance.</p>
          </div>
        </article>
      </div>
    </section>

    <!-- INTEGRATIONS & PAYMENTS -->
    <section class="section">
      <div class="section-head">
        <span class="section-kicker">Modular Ecosystem</span>
        <h2>Connect Delivery, Payments &amp; Branded Mobile Apps</h2>
        <p>Start lean and activate integrations only when your business needs them.</p>
      </div>

      <div class="integrations-grid">
        <article class="int-card">
          <div class="int-head">
            <div class="int-icon-box">
              <img src="assets/images/integrations/ubereats.svg" alt="Uber Eats" loading="lazy" />
            </div>
            <div>
              <span class="int-pill">Delivery Channel</span>
              <h4>Uber Eats Integration</h4>
            </div>
          </div>
          <p>Push your menu and stock status directly to Uber Eats and receive incoming delivery orders straight into POS &amp; KDS.</p>
          <div class="int-foot">
            <a routerLink="/pricing">View Add-on Pricing →</a>
          </div>
        </article>

        <article class="int-card">
          <div class="int-head">
            <div class="int-icon-box dark-box rounded-box">
              <img src="assets/images/integrations/uber-direct.webp" alt="Uber Direct" loading="lazy" />
            </div>
            <div>
              <span class="int-pill">On-Demand Courier</span>
              <h4>Uber Direct Dispatch</h4>
            </div>
          </div>
          <p>Offer commission-free online delivery on your own website and dispatch Uber Direct couriers with live tracking.</p>
          <div class="int-foot">
            <a routerLink="/pricing">View Add-on Pricing →</a>
          </div>
        </article>

        <article class="int-card">
          <div class="int-head">
            <div class="int-icon-box">
              <img src="assets/images/integrations/yoco.png" alt="Yoco" loading="lazy" />
            </div>
            <div>
              <span class="int-pill">Online Payments</span>
              <h4>Yoco Hosted Checkout</h4>
            </div>
          </div>
          <p>Accept fast card payments directly into your business's own Yoco merchant account for QR and online orders.</p>
          <div class="int-foot">
            <a routerLink="/pricing">View Add-on Pricing →</a>
          </div>
        </article>

        <article class="int-card">
          <div class="int-head">
            <div class="int-icon-box">
              <img src="assets/images/integrations/payfast.svg" alt="PayFast" loading="lazy" />
            </div>
            <div>
              <span class="int-pill">Payments &amp; EFT</span>
              <h4>PayFast + Saved Cards</h4>
            </div>
          </div>
          <p>Offer Instant EFT, credit/debit cards, and returning-customer saved cards through your PayFast merchant profile.</p>
          <div class="int-foot">
            <a routerLink="/pricing">View Add-on Pricing →</a>
          </div>
        </article>

        <article class="int-card">
          <div class="int-head">
            <div
              class="int-icon-box media-box"
              (click)="openLightboxByPath('assets/images/integrations/mobile-app-screenshot.jpg', 'Branded Android & iOS Mobile Apps', 'Your own white-label customer ordering app on Google Play and the Apple App Store with push notifications and live order tracking.')"
              title="Click to preview mobile app"
            >
              <img src="assets/images/integrations/mobile-app-screenshot.jpg" alt="RestRun Branded Mobile App" loading="lazy" />
            </div>
            <div>
              <span class="int-pill">Mobile Apps</span>
              <h4>Branded Android &amp; iOS Apps</h4>
            </div>
          </div>
          <p>Launch your own Google Play &amp; Apple App Store ordering app with push notifications, loyalty, and in-app version control.</p>
          <div class="int-foot">
            <button
              type="button"
              class="int-preview-link"
              (click)="openLightboxByPath('assets/images/integrations/mobile-app-screenshot.jpg', 'Branded Android & iOS Mobile Apps', 'Your own white-label customer ordering app on Google Play and the Apple App Store with push notifications and live order tracking.')"
            >
              Preview Mobile App ↗
            </button>
          </div>
        </article>

        <article class="int-card">
          <div class="int-head">
            <div
              class="int-icon-box media-box"
              (click)="openLightboxByPath('assets/images/integrations/thermal-printer.jpg', 'ESC/POS Thermal Receipt & Kitchen Printers', 'Direct USB and network thermal printing for customer receipts and Kitchen Order Tickets (KOT) via the RestRun Device Agent.')"
              title="Click to preview thermal printer"
            >
              <img src="assets/images/integrations/thermal-printer.jpg" alt="ESC/POS Thermal Printer" loading="lazy" />
            </div>
            <div>
              <span class="int-pill">Hardware</span>
              <h4>ESC/POS Thermal Printers</h4>
            </div>
          </div>
          <p>Print customer receipts and kitchen order tickets (KOT) over USB or network printers with our lightweight Device Agent.</p>
          <div class="int-foot">
            <button
              type="button"
              class="int-preview-link"
              (click)="openLightboxByPath('assets/images/integrations/thermal-printer.jpg', 'ESC/POS Thermal Receipt & Kitchen Printers', 'Direct USB and network thermal printing for customer receipts and Kitchen Order Tickets (KOT) via the RestRun Device Agent.')"
            >
              Preview Hardware ↗
            </button>
          </div>
        </article>
      </div>
    </section>

    <!-- HOW MODULAR LICENSING WORKS -->
    <section class="section alt-surface">
      <div class="section-head">
        <span class="section-kicker">Simple Rollout</span>
        <h2>Go Live in Three Steps</h2>
      </div>
      <div class="steps-grid">
        <div class="step-card">
          <div class="step-num">1</div>
          <h4>Choose Plan &amp; Add-ons</h4>
          <p>Use the pricing calculator to pick your base tier, toggle optional modules, and choose monthly or annual billing.</p>
        </div>
        <div class="step-card">
          <div class="step-num">2</div>
          <h4>Upload Brand &amp; Pay Online</h4>
          <p>Submit your business name, domain, logo, favicon, and brand colors, then pay securely via Yoco or PayFast.</p>
        </div>
        <div class="step-card">
          <div class="step-num">3</div>
          <h4>Scale Without Redeploying</h4>
          <p>Your signed license keeps your site active and lets you unlock new add-ons or extra branches from your self-serve portal anytime.</p>
        </div>
      </div>
    </section>

    <!-- FINAL CTA BANNER -->
    <section class="cta-banner">
      <div class="cta-banner-inner">
        <h2>Ready to Power Your Business with RestRun?</h2>
        <p>Start with Core POS from R399/month and add features only as you grow.</p>
        <div class="cta-banner-actions">
          <a routerLink="/pricing" role="button" class="btn-white">Calculate Your Price</a>
          <a routerLink="/book-demo" role="button" class="btn-ghost">Book a Live Demo</a>
          <a routerLink="/subscribe" role="button" class="btn-ghost">Subscribe &amp; Onboard →</a>
        </div>
      </div>
    </section>

    <!-- LIGHTBOX MODAL -->
    @if (lightboxShot(); as shot) {
      <div class="lightbox-backdrop" (click)="closeLightbox()" role="dialog" aria-modal="true">
        <div class="lightbox-content" (click)="$event.stopPropagation()">
          <header class="lightbox-header">
            <div>
              <strong>{{ shot.title }}</strong>
              <p>{{ shot.caption }}</p>
            </div>
            <button type="button" class="lightbox-close" (click)="closeLightbox()" aria-label="Close preview">✕</button>
          </header>
          <img [src]="shot.src" [alt]="shot.title" />
        </div>
      </div>
    }
  `,
  styles: [`
    .hero-wrap {
      background: radial-gradient(ellipse at top, var(--restrun-orange-soft), transparent 62%);
      padding: 2.25rem 1rem 3rem;
    }
    .hero-inner { max-width: 1120px; margin: 0 auto; text-align: center; }
    .eyebrow {
      display: inline-block;
      padding: 0.35rem 1rem;
      border-radius: 999px;
      font-size: 0.84rem;
      font-weight: 600;
      background: var(--restrun-orange-soft);
      color: var(--restrun-orange);
      border: 1px solid var(--restrun-orange-border);
      margin-bottom: 1.1rem;
    }
    .hero-inner h1 {
      font-size: clamp(2.1rem, 4.4vw, 3.45rem);
      line-height: 1.1;
      max-width: 860px;
      margin: 0 auto 1.1rem;
      letter-spacing: -0.02em;
    }
    .accent { color: var(--restrun-orange); }
    .hero-lead {
      font-size: 1.08rem;
      max-width: 760px;
      margin: 0 auto 1.85rem;
      color: var(--pico-muted-color);
      line-height: 1.6;
    }
    .hero-cta {
      display: flex;
      gap: 0.85rem;
      justify-content: center;
      align-items: center;
      flex-wrap: wrap;
      margin-bottom: 1.75rem;
    }
    .cta-primary { font-weight: 600; padding-inline: 1.5rem; }
    .tour-link { font-weight: 600; text-decoration: none; color: var(--restrun-orange); padding: 0.5rem 0.75rem; }
    .trust-bar {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0.5rem 1.35rem;
      font-size: 0.86rem;
      color: var(--pico-muted-color);
      margin-bottom: 2.25rem;
    }
    .trust-bar span::before { content: "✓ "; color: var(--restrun-orange); font-weight: 700; }

    .hero-preview { max-width: 1020px; margin: 0 auto; }
    .preview-tabs {
      display: inline-flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0.45rem;
      margin-bottom: 1rem;
    }
    .preview-tab {
      padding: 0.45rem 1rem;
      font-size: 0.88rem;
      font-weight: 600;
      border-radius: 999px;
      margin: 0;
      cursor: pointer;
    }

    .browser-frame {
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid var(--pico-muted-border-color);
      background: var(--pico-card-background-color);
      box-shadow: 0 22px 50px -18px rgba(0, 0, 0, 0.25);
      cursor: zoom-in;
      transition: transform 0.18s ease, box-shadow 0.18s ease;
    }
    .browser-frame:hover {
      transform: translateY(-2px);
      box-shadow: 0 26px 56px -16px rgba(234, 88, 12, 0.22);
    }
    .browser-bar {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.55rem 0.9rem;
      border-bottom: 1px solid var(--pico-muted-border-color);
      background: var(--pico-card-sectioning-background-color);
      font-size: 0.78rem;
      color: var(--pico-muted-color);
    }
    .dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
    .dot.red { background: #ef4444; }
    .dot.amber { background: #f59e0b; }
    .dot.green { background: #22c55e; }
    .browser-url { margin-left: 0.5rem; font-family: var(--pico-font-family-monospace); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .zoom-hint { margin-left: auto; font-weight: 600; color: var(--restrun-orange); white-space: nowrap; }
    .frame-img { display: block; width: 100%; height: auto; background: #fff; }
    .hero-caption, .shot-caption {
      margin-top: 0.75rem;
      font-size: 0.9rem;
      color: var(--pico-muted-color);
      text-align: center;
    }

    .stats-strip {
      border-block: 1px solid var(--pico-muted-border-color);
      background: var(--pico-card-background-color);
      padding: 1.75rem 1rem;
    }
    .stats-grid {
      max-width: 1040px;
      margin: 0 auto;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 1.25rem;
      text-align: center;
    }
    .stat strong {
      display: block;
      font-family: var(--pico-font-family-headings);
      font-size: 2rem;
      color: var(--restrun-orange);
      line-height: 1.1;
    }
    .stat strong span { font-size: 1rem; font-weight: 500; }
    .stat small { color: var(--pico-muted-color); font-size: 0.88rem; }

    .section { max-width: 1180px; margin: 0 auto; padding: 3.75rem 1rem; }
    .alt-surface {
      max-width: none;
      background: var(--pico-card-sectioning-background-color);
      border-block: 1px solid var(--pico-muted-border-color);
    }
    .alt-surface > * { max-width: 1180px; margin-inline: auto; }
    .section-head { text-align: center; max-width: 720px; margin: 0 auto 2.25rem; }
    .section-kicker {
      display: inline-block;
      font-size: 0.8rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--restrun-orange);
      margin-bottom: 0.35rem;
    }
    .section-head h2 { margin-bottom: 0.5rem; font-size: clamp(1.65rem, 3vw, 2.3rem); }
    .section-head p { color: var(--pico-muted-color); margin: 0; }

    .cat-tabs {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0.5rem;
      margin-bottom: 2rem;
    }
    .cat-tab {
      padding: 0.55rem 1.1rem;
      font-size: 0.9rem;
      font-weight: 600;
      border-radius: 8px;
      margin: 0;
      cursor: pointer;
    }

    .showcase-panel {
      display: grid;
      grid-template-columns: minmax(290px, 0.95fr) minmax(320px, 1.45fr);
      gap: 2.25rem;
      align-items: start;
    }
    @media (max-width: 920px) { .showcase-panel { grid-template-columns: 1fr; } }

    .module-badge {
      display: inline-block;
      font-size: 0.78rem;
      font-weight: 700;
      padding: 0.25rem 0.7rem;
      border-radius: 999px;
      background: var(--restrun-orange-soft);
      color: var(--restrun-orange);
      margin-bottom: 0.75rem;
    }
    .showcase-copy h3 { font-size: 1.55rem; margin-bottom: 0.65rem; }
    .muted { color: var(--pico-muted-color); }
    .check-list { list-style: none; padding: 0; margin: 1.25rem 0 1.5rem; display: grid; gap: 0.6rem; }
    .check-list li { padding-left: 1.4rem; position: relative; font-size: 0.95rem; }
    .check-list li::before {
      content: "✓";
      position: absolute;
      left: 0;
      color: var(--restrun-orange);
      font-weight: 700;
    }

    .thumb-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(115px, 1fr));
      gap: 0.6rem;
      margin-top: 0.85rem;
    }
    .thumb-btn {
      padding: 0.4rem;
      border-radius: 8px;
      border-width: 2px;
      text-align: center;
      margin: 0;
      cursor: pointer;
    }
    .thumb-btn.active {
      --pico-background-color: var(--restrun-surface-hover);
      --pico-border-color: var(--restrun-orange);
      --pico-color: var(--restrun-orange);
    }
    .thumb-btn img { width: 100%; aspect-ratio: 16 / 10; object-fit: cover; border-radius: 4px; display: block; margin-bottom: 0.3rem; }
    .thumb-btn span { font-size: 0.75rem; font-weight: 600; display: block; line-height: 1.2; }

    .spotlight-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 1.5rem;
    }
    .spotlight-card { margin: 0; padding: 0; overflow: hidden; display: flex; flex-direction: column; }
    .spotlight-card img { width: 100%; aspect-ratio: 16 / 10; object-fit: cover; cursor: zoom-in; border-bottom: 1px solid var(--pico-muted-border-color); }
    .spotlight-body { padding: 1.25rem; }
    .spotlight-body h3 { font-size: 1.18rem; margin: 0.35rem 0 0.5rem; }
    .spotlight-body p { font-size: 0.92rem; color: var(--pico-muted-color); margin: 0; }
    .tag { font-size: 0.78rem; font-weight: 700; color: var(--restrun-orange); text-transform: uppercase; letter-spacing: 0.04em; }

    .partners-strip {
      padding: 1.5rem 1rem;
      border-bottom: 1px solid var(--restrun-border);
      background: var(--restrun-surface-subtle);
    }
    .partners-inner {
      max-width: 1120px;
      margin: 0 auto;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 1rem 1.75rem;
    }
    .partners-label {
      font-size: 0.78rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--restrun-text-muted);
    }
    .partner-logos {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 0.85rem;
    }
    .partner-badge {
      background: #ffffff;
      border: 1px solid var(--restrun-border);
      border-radius: 12px;
      padding: 0.45rem 1.05rem;
      height: 50px;
      min-width: 126px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
      transition: transform 0.15s ease, border-color 0.15s ease;
    }
    .partner-badge.dark-badge {
      background: #000000;
      border-color: rgba(255, 255, 255, 0.14);
    }
    .partner-badge:hover {
      transform: translateY(-1px);
      border-color: var(--restrun-orange-border);
    }
    .partner-badge img {
      max-height: 26px;
      max-width: 108px;
      width: auto;
      object-fit: contain;
      display: block;
    }

    .integrations-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 1.35rem;
    }
    .int-card {
      margin: 0;
      padding: 1.5rem;
      border-radius: 16px;
      border: 1px solid var(--restrun-border);
      background: var(--restrun-surface);
      display: flex;
      flex-direction: column;
      gap: 1rem;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.03);
      transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
    }
    .int-card:hover {
      transform: translateY(-3px);
      box-shadow: 0 14px 30px rgba(0, 0, 0, 0.08);
      border-color: var(--restrun-orange-border);
    }
    .int-head {
      display: flex;
      align-items: center;
      gap: 1rem;
    }
    .int-icon-box {
      width: 64px;
      height: 64px;
      flex-shrink: 0;
      border-radius: 16px;
      background: #ffffff;
      border: 1px solid var(--restrun-border);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0.5rem;
      overflow: hidden;
    }
    .int-icon-box img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
    }
    .int-icon-box.dark-box {
      background: #000000;
      border-color: rgba(255, 255, 255, 0.14);
      padding: 0.35rem;
    }
    .int-icon-box.rounded-box {
      border-radius: 18px;
    }
    .int-icon-box.media-box {
      padding: 0;
      cursor: zoom-in;
    }
    .int-icon-box.media-box img {
      object-fit: cover;
      transition: transform 0.2s ease;
    }
    .int-icon-box.media-box:hover img {
      transform: scale(1.08);
    }
    .int-pill {
      display: inline-block;
      font-size: 0.72rem;
      font-weight: 700;
      color: var(--restrun-orange);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .int-card h4 { margin: 0.15rem 0 0; font-size: 1.08rem; line-height: 1.25; }
    .int-card p { font-size: 0.92rem; color: var(--pico-muted-color); margin: 0; line-height: 1.6; flex: 1; }
    .int-foot {
      padding-top: 0.85rem;
      border-top: 1px solid var(--restrun-border);
      display: flex;
      align-items: center;
    }
    .int-foot a,
    .int-preview-link {
      font-size: 0.84rem;
      font-weight: 700;
      color: var(--restrun-orange);
      text-decoration: none;
      background: transparent;
      border: none;
      padding: 0;
      margin: 0;
      cursor: pointer;
      width: auto;
    }
    .int-foot a:hover,
    .int-preview-link:hover {
      color: var(--restrun-orange-hover);
      text-decoration: underline;
    }

    .steps-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 1.5rem;
      text-align: center;
    }
    .step-card { padding: 1.25rem; }
    .step-num {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: var(--restrun-orange);
      color: #fff;
      font-weight: 700;
      font-size: 1.1rem;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 0.85rem;
    }
    .step-card p { color: var(--pico-muted-color); font-size: 0.94rem; }

    .cta-banner { padding: 0 1rem; margin: 3rem auto 0; max-width: 1180px; }
    .cta-banner-inner {
      border-radius: 16px;
      padding: 3rem 1.75rem;
      text-align: center;
      background: linear-gradient(135deg, #ea580c 0%, #f97316 55%, #c2410c 100%);
      color: #ffffff;
    }
    .cta-banner-inner h2 { color: #ffffff; margin-bottom: 0.5rem; font-size: clamp(1.6rem, 3vw, 2.2rem); }
    .cta-banner-inner p { color: rgba(255, 255, 255, 0.92); margin-bottom: 1.5rem; font-size: 1.05rem; }
    .cta-banner-actions { display: flex; justify-content: center; gap: 0.85rem; flex-wrap: wrap; }
    .btn-white { background: #ffffff; color: #c2410c; border-color: #ffffff; font-weight: 700; }
    .btn-white:hover { background: #fff7ed; color: #9a3412; border-color: #fff7ed; }
    .btn-ghost { background: transparent; color: #ffffff; border-color: rgba(255, 255, 255, 0.75); font-weight: 600; }
    .btn-ghost:hover { background: rgba(255, 255, 255, 0.14); color: #ffffff; border-color: #ffffff; }

    .lightbox-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1000;
      background: rgba(15, 23, 42, 0.86);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
    }
    .lightbox-content {
      max-width: 1200px;
      width: 100%;
      max-height: 92vh;
      background: var(--pico-card-background-color);
      border-radius: 12px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .lightbox-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.85rem 1.25rem;
      border-bottom: 1px solid var(--pico-muted-border-color);
    }
    .lightbox-header p { margin: 0; font-size: 0.85rem; color: var(--pico-muted-color); }
    .lightbox-close {
      background: transparent;
      border: 1px solid var(--pico-muted-border-color);
      color: var(--pico-color);
      padding: 0.3rem 0.65rem;
      margin: 0;
      cursor: pointer;
    }
    .lightbox-content img { width: 100%; max-height: calc(92vh - 76px); object-fit: contain; background: #fff; }
  `]
})
export class MarketingHomeComponent {
  readonly heroShots: ProductShot[] = [
    {
      title: 'POS Terminal',
      tag: 'pos',
      src: 'assets/images/screenshots/pos.png',
      caption: 'Visual touch-friendly POS with combo deals, item modifiers, instant cart totals, and 1-click Create & Pay.'
    },
    {
      title: 'Executive Dashboard',
      tag: 'dashboard',
      src: 'assets/images/screenshots/dashboard.png',
      caption: 'Real-time sales trends, order status breakdown, top-selling items, service time, and low-stock alerts.'
    },
    {
      title: 'Kitchen Display (KDS)',
      tag: 'kds',
      src: 'assets/images/screenshots/kitchen-display.png',
      caption: 'Live Kanban kitchen queue with elapsed prep timers, modifier callouts, and Start Cooking / Pay & Start actions.'
    },
    {
      title: 'TV Menu Board',
      tag: 'menu-board',
      src: 'assets/images/screenshots/menu-board.png',
      caption: 'High-impact digital menu boards synced directly with your POS prices, variants, and live stock availability.'
    }
  ];

  readonly categories: FeatureCategory[] = [
    {
      id: 'pos',
      label: 'POS, Tables & Menu',
      badge: 'Included in Starter Plan',
      headline: 'Built for Peak-Hour Speed at the Counter & Tables',
      summary: 'Process dine-in, takeaway, and delivery orders in seconds with full modifier support, combo meals, live table statuses, and instant ESC/POS thermal receipt printing.',
      highlights: [
        'Touch-optimized visual menu with category filters, search, and prep times',
        'Multi-option modifiers, combo offers, and scheduled availability windows',
        'Live table floor management with order splitting and dine-in tracking',
        'Instant English & Arabic (EN/عربي) interface switching'
      ],
      shots: [
        { title: 'POS Checkout', tag: 'pos', src: 'assets/images/screenshots/pos.png', caption: 'Fast visual POS checkout with live cart, modifiers, and split order types.' },
        { title: 'Orders Queue', tag: 'orders', src: 'assets/images/screenshots/orders.png', caption: 'Unified order history and live status management across dine-in, takeaway, and delivery.' },
        { title: 'Table Management', tag: 'tables', src: 'assets/images/screenshots/tables.png', caption: 'Monitor occupied and available tables at a glance with instant order attachment.' },
        { title: 'Menu & Modifiers', tag: 'menu', src: 'assets/images/screenshots/menu-items.png', caption: 'Manage dishes, photos, variants, online pricing, and temporary out-of-stock hides.' }
      ]
    },
    {
      id: 'kitchen',
      label: 'Kitchen & Forecast',
      badge: 'Modular Add-on · Included in Growth',
      headline: 'Keep Every Ticket Moving Without Paper Bottlenecks',
      summary: 'Route orders straight from POS, QR tables, and Uber Eats to live kitchen screens with color-coded delay warnings and prep-volume forecasting.',
      highlights: [
        'New Orders → In Progress → Ready to Serve Kanban columns',
        'Automatic amber (≥10 min) and red (≥20 min) prep-time alerts',
        'Item-level check-off boxes and modifier badges for zero kitchen mistakes',
        'Kitchen Forecast predicts upcoming dish prep demand before rush hour'
      ],
      shots: [
        { title: 'Kitchen Display (KDS)', tag: 'kds', src: 'assets/images/screenshots/kitchen-display.png', caption: 'Live Kanban KDS with prep timers, item checkboxes, and Start Cooking workflow.' },
        { title: 'Kitchen Forecast', tag: 'forecast', src: 'assets/images/screenshots/kitchen-forecast.png', caption: 'Plan ingredient prep and line staffing using real historical dish demand.' }
      ]
    },
    {
      id: 'customer',
      label: 'Menu Boards, CRM & Mobile',
      badge: 'Modular Add-ons',
      headline: 'Engage Customers In-Store & On Their Phones',
      summary: 'Turn every screen and smartphone into a commission-free ordering channel with digital TV menu boards, targeted push notifications, promos, and your own branded mobile apps.',
      highlights: [
        'Auto-synced TV Digital Menu Boards with QR ordering callouts',
        'Centralized Customer CRM with order history and contact profiles',
        'In-app promotional banners, advertisements, and push notification campaigns',
        'Built-in Android & iOS version policy and update management'
      ],
      shots: [
        { title: 'Digital Menu Board', tag: 'menu-board', src: 'assets/images/screenshots/menu-board.png', caption: 'Live TV menu display showcasing dishes, pricing tiers, and QR table ordering.' },
        { title: 'Customer Directory', tag: 'customers', src: 'assets/images/screenshots/customers.png', caption: 'Track repeat guests, order value, and customer engagement in one CRM.' },
        { title: 'Advertisements', tag: 'ads', src: 'assets/images/screenshots/advertisements.png', caption: 'Schedule promotional hero banners and combo offers across your ordering channels.' },
        { title: 'Push Notifications', tag: 'notifications', src: 'assets/images/screenshots/send-notification.png', caption: 'Send targeted Firebase push campaigns to bring hungry customers back.' },
        { title: 'Mobile App Versions', tag: 'mobile', src: 'assets/images/screenshots/mobile-app-versions.png', caption: 'Control minimum supported Android & iOS app versions remotely.' }
      ]
    },
    {
      id: 'inventory',
      label: 'Inventory & Purchasing',
      badge: 'Modular Add-on · Included in Enterprise',
      headline: 'Control Stock Cost & Never Run Out Mid-Shift',
      summary: 'Track stock levels across branches, run physical stock counts, manage suppliers, and raise purchase orders that feed directly into your accounting ledger.',
      highlights: [
        'Real-time stock balances with automatic low-stock dashboard alerts',
        'Guided physical stock counts with variance reconciliation',
        'Supplier directory with contact info and purchase history',
        'End-to-end Purchase Orders from draft to goods received'
      ],
      shots: [
        { title: 'Inventory Items', tag: 'inventory', src: 'assets/images/screenshots/inventory.png', caption: 'Monitor ingredient quantities, reorder thresholds, and unit costs.' },
        { title: 'Stock Count', tag: 'stock-count', src: 'assets/images/screenshots/stock-count.png', caption: 'Conduct fast physical stock takes and spot shrinkage early.' },
        { title: 'Suppliers', tag: 'suppliers', src: 'assets/images/screenshots/suppliers.png', caption: 'Manage vendor details, payment terms, and supply catalog.' },
        { title: 'Purchase Orders', tag: 'purchase-orders', src: 'assets/images/screenshots/purchase-orders.png', caption: 'Create, track, and receive supplier purchase orders cleanly.' }
      ]
    },
    {
      id: 'accounting',
      label: 'Accounting & Finance',
      badge: 'Modular Add-on · Included in Enterprise',
      headline: 'Real Double-Entry Accounting Built for Daily Operations',
      summary: 'Skip manual CSV imports into separate bookkeeping software — RestRun ships with a complete Chart of Accounts, automated journals, bank tracking, Trial Balance, and financial statements.',
      highlights: [
        'Full Chart of Accounts tailored for sales revenue, COGS, and operating expenses',
        'Automated & manual double-entry Journal Entries with audit trail',
        'Bank Account management and cash/card settlement reconciliation',
        'Instant Trial Balance, Income Statement, and Financial Reports'
      ],
      shots: [
        { title: 'Accounting Overview', tag: 'accounting', src: 'assets/images/screenshots/accounting.png', caption: 'Real-time financial health overview connected directly to POS sales.' },
        { title: 'Chart of Accounts', tag: 'coa', src: 'assets/images/screenshots/chart-of-accounts.png', caption: 'Structured assets, liabilities, equity, revenue, and expense accounts.' },
        { title: 'Journal Entries', tag: 'journals', src: 'assets/images/screenshots/journal-entries.png', caption: 'Balanced debit/credit journal ledger with full traceability.' },
        { title: 'Bank Accounts', tag: 'banks', src: 'assets/images/screenshots/bank-accounts.png', caption: 'Track cash drawers, card settlements, and business bank accounts.' },
        { title: 'Trial Balance', tag: 'trial-balance', src: 'assets/images/screenshots/trial-balance.png', caption: 'Verify balanced debits and credits across any accounting period.' },
        { title: 'Financial Reports', tag: 'financial-reports', src: 'assets/images/screenshots/financial-reports.png', caption: 'Generate management-ready financial statements in one click.' }
      ]
    },
    {
      id: 'analytics',
      label: 'Analytics, Closure & Admin',
      badge: 'Included in Starter Plan',
      headline: 'Complete Visibility Over Every Shift, Item & Staff Role',
      summary: 'Track daily revenue, top-selling items, cash-up day closures, and granular staff permissions across one or many branches.',
      highlights: [
        'Live executive KPI dashboard with revenue trends and order mix',
        'Item Sales & Revenue Reports to identify your highest-margin dishes',
        'Structured Day Closure cash-up & payment-method reconciliation',
        'Role-based staff access control and per-branch configuration'
      ],
      shots: [
        { title: 'Executive Dashboard', tag: 'dashboard', src: 'assets/images/screenshots/dashboard.png', caption: 'Monitor sales, pending orders, average service time, and top items live.' },
        { title: 'Reports Suite', tag: 'reports', src: 'assets/images/screenshots/reports.png', caption: 'Filterable operational and revenue reports across date ranges and branches.' },
        { title: 'Item Sales', tag: 'items-sales', src: 'assets/images/screenshots/items-sales.png', caption: 'See exact unit volume and revenue contribution for every dish.' },
        { title: 'Day Closure', tag: 'day-closure', src: 'assets/images/screenshots/day-closure.png', caption: 'Close shifts cleanly with cash, card, and online payment reconciliation.' },
        { title: 'Users & Roles', tag: 'users', src: 'assets/images/screenshots/users-and-roles.png', caption: 'Assign Cashier, Waiter, Kitchen, Manager, and Admin permissions.' },
        { title: 'Platform Settings', tag: 'settings', src: 'assets/images/screenshots/settings.png', caption: 'Configure branding, branches, payment gateways, and subscription status.' }
      ]
    }
  ];

  readonly activeHeroIndex = signal(0);
  readonly activeCategoryId = signal('pos');
  readonly activeShotIndex = signal(0);
  readonly lightboxShot = signal<ProductShot | null>(null);

  readonly activeCategory = computed(() =>
    this.categories.find(c => c.id === this.activeCategoryId()) ?? this.categories[0]
  );

  readonly activeShot = computed(() => {
    const shots = this.activeCategory().shots;
    return shots[this.activeShotIndex()] ?? shots[0];
  });

  selectCategory(id: string): void {
    this.activeCategoryId.set(id);
    this.activeShotIndex.set(0);
  }

  openLightbox(shot: ProductShot): void {
    this.lightboxShot.set(shot);
  }

  openLightboxByPath(src: string, title: string, caption: string): void {
    this.lightboxShot.set({ src, title, caption, tag: '' });
  }

  closeLightbox(): void {
    this.lightboxShot.set(null);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.lightboxShot()) {
      this.closeLightbox();
    }
  }
}

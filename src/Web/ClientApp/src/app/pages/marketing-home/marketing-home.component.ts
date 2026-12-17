import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  standalone: true,
  imports: [CommonModule, RouterModule],
  selector: 'app-marketing-home',
  template: `
    <section class="hero">
      <span class="pill">Built for South African &amp; Global Restaurants</span>
      <h1>One Affordable POS.<br />Add Power Only When You Need It.</h1>
      <p class="lead">
        Launch your restaurant on your own domain with RestRun POS from <strong>R399/month</strong>,
        then unlock Kitchen Display (KDS), QR Ordering, Uber Eats, Uber Direct, Yoco, PayFast,
        Accounting, Inventory, and branded Android &amp; iOS apps anytime — with zero redeploys.
      </p>
      <div class="hero-actions">
        <a routerLink="/pricing" role="button">Build Your Plan &amp; Pricing</a>
        <a routerLink="/subscribe" role="button" class="secondary outline">Start Onboarding Now</a>
      </div>
    </section>

    <section class="section">
      <h2>Everything Your Restaurant Needs</h2>
      <div class="feature-grid">
        <article class="card">
          <h3>Core POS &amp; Tables</h3>
          <p>Fast dine-in, takeaway &amp; delivery checkout, split payments, modifiers, ESC/POS thermal receipt &amp; KOT printing, and day closure reports.</p>
          <small class="tag">Included in Starter</small>
        </article>
        <article class="card">
          <h3>Kitchen Display System (KDS)</h3>
          <p>Live Kanban kitchen screens, prep timers, order bump notifications, and kitchen demand forecasting.</p>
          <small class="tag">Modular Add-on</small>
        </article>
        <article class="card">
          <h3>QR &amp; Online Ordering</h3>
          <p>Commission-free table QR ordering, branded customer portal, live order tracking, and digital TV menu boards.</p>
          <small class="tag">Modular Add-on</small>
        </article>
        <article class="card">
          <h3>Uber Eats &amp; Uber Direct</h3>
          <p>Auto-sync menus, stock availability, and incoming Uber Eats orders into POS &amp; KDS, plus on-demand Uber Direct courier dispatch.</p>
          <small class="tag">Integration Add-ons</small>
        </article>
        <article class="card">
          <h3>Yoco &amp; PayFast Checkout</h3>
          <p>Accept hosted card, instant EFT, and saved-card payments directly into your own restaurant Yoco or PayFast merchant account.</p>
          <small class="tag">Payment Add-ons</small>
        </article>
        <article class="card">
          <h3>Inventory, Accounting &amp; Mobile</h3>
          <p>Ingredient stock counts, supplier purchase orders, automated double-entry journals, bank reconciliation, and branded Android &amp; iOS apps.</p>
          <small class="tag">Growth &amp; Mobile Add-ons</small>
        </article>
      </div>
    </section>

    <section class="section how-it-works">
      <h2>How Modular Licensing Works</h2>
      <div class="steps">
        <div class="step">
          <div class="step-num">1</div>
          <h4>Start Low-Cost</h4>
          <p>Pick the Starter POS base plan and upload your logo, favicon, and domain during online signup.</p>
        </div>
        <div class="step">
          <div class="step-num">2</div>
          <h4>Unlock Add-ons Instantly</h4>
          <p>Need Uber Eats or Yoco next month? Enable it from your self-serve portal — your signed license updates automatically.</p>
        </div>
        <div class="step">
          <div class="step-num">3</div>
          <h4>Dedicated Deployment</h4>
          <p>Your restaurant runs on your own domain with isolated data, automatic renewal reminders, and graceful offline resilience.</p>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .hero { text-align: center; padding: 3.5rem 1rem 2.5rem; max-width: 820px; margin: 0 auto; }
    .pill { display: inline-block; padding: 0.3rem 0.9rem; border-radius: 999px; font-size: 0.85rem; font-weight: 600; background: var(--pico-primary-focus); color: var(--pico-primary); margin-bottom: 1rem; }
    .hero h1 { font-size: clamp(2rem, 4vw, 3.1rem); line-height: 1.15; margin-bottom: 1rem; }
    .lead { font-size: 1.1rem; color: var(--pico-muted-color); margin-bottom: 1.75rem; }
    .hero-actions { display: flex; gap: 0.85rem; justify-content: center; flex-wrap: wrap; }
    .section { max-width: 1100px; margin: 0 auto; padding: 2rem 1rem; }
    .section h2 { text-align: center; margin-bottom: 1.75rem; }
    .feature-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 1.25rem; }
    .card { margin: 0; display: flex; flex-direction: column; justify-content: space-between; }
    .card h3 { margin-bottom: 0.5rem; font-size: 1.15rem; }
    .card p { font-size: 0.95rem; color: var(--pico-muted-color); }
    .tag { font-weight: 600; color: var(--pico-primary); }
    .steps { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1.5rem; text-align: center; }
    .step-num { width: 40px; height: 40px; border-radius: 50%; background: var(--pico-primary); color: #fff; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; margin-bottom: 0.75rem; }
  `]
})
export class MarketingHomeComponent {}

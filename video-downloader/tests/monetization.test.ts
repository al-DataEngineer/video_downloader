import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  getDonationUrl,
  isAdsEnabled,
  isValidHttpsUrl,
  resolveAdSlot,
} from "../src/config/monetization";
import { DonationButton } from "../src/components/DonationButton";
import { AdSlot } from "../src/components/AdSlot";

describe("monetization URL & config validation", () => {
  it("accepts valid https URLs and rejects unsafe schemes or credentials", () => {
    expect(isValidHttpsUrl("https://saweria.co/contoh")).toBe(true);
    expect(isValidHttpsUrl("  https://trakteer.id/contoh/tip  ")).toBe(true);

    expect(isValidHttpsUrl("")).toBe(false);
    expect(isValidHttpsUrl("   ")).toBe(false);
    expect(isValidHttpsUrl("http://saweria.co/contoh")).toBe(false);
    expect(isValidHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isValidHttpsUrl("data:text/html,<script>alert(1)</script>")).toBe(
      false
    );
    expect(isValidHttpsUrl("file:///etc/passwd")).toBe(false);
    expect(isValidHttpsUrl("https://user:pass@example.com")).toBe(false);
    expect(isValidHttpsUrl("https://saweria.co@evil.com")).toBe(false);
  });

  it("returns null for empty or non-https donation URLs", () => {
    expect(getDonationUrl(undefined)).toBeNull();
    expect(getDonationUrl("")).toBeNull();
    expect(getDonationUrl("http://saweria.co/test")).toBeNull();
    expect(getDonationUrl("javascript:alert(1)")).toBeNull();
    expect(getDonationUrl("https://saweria.co/test")).toBe(
      "https://saweria.co/test"
    );
  });

  it("enables ads only when NEXT_PUBLIC_ADS_ENABLED is strictly 'true'", () => {
    expect(isAdsEnabled(undefined)).toBe(false);
    expect(isAdsEnabled("")).toBe(false);
    expect(isAdsEnabled("false")).toBe(false);
    expect(isAdsEnabled("1")).toBe(false);
    expect(isAdsEnabled("true")).toBe(true);
    expect(isAdsEnabled(" TRUE ")).toBe(true);
  });

  it("resolves ad slots strictly when enabled and URL is valid https", () => {
    expect(
      resolveAdSlot("below-result", {
        enabled: false,
        mode: "affiliate",
        affiliate: { href: "https://example.com/promo" },
      })
    ).toBeNull();

    expect(
      resolveAdSlot("below-result", {
        enabled: true,
        mode: "affiliate",
        affiliate: { href: "javascript:alert(1)" },
      })
    ).toBeNull();

    expect(
      resolveAdSlot("above-footer", {
        enabled: true,
        mode: "network",
        network: { iframeSrc: "http://ads.example.com/banner" },
      })
    ).toBeNull();

    const affiliate = resolveAdSlot("below-result", {
      enabled: true,
      mode: "affiliate",
      affiliate: {
        title: "Cloud Storage",
        description: "Backup video aman.",
        ctaLabel: "Coba",
        href: "https://example.com/deal",
      },
    });
    expect(affiliate?.mode).toBe("affiliate");
  });
});

describe("DonationButton rendering", () => {
  it("renders nothing when URL is missing or non-https", () => {
    expect(renderToStaticMarkup(createElement(DonationButton, { href: "" }))).toBe(
      ""
    );
    expect(
      renderToStaticMarkup(
        createElement(DonationButton, { href: "javascript:alert(1)" })
      )
    ).toBe("");
    expect(
      renderToStaticMarkup(
        createElement(DonationButton, { href: "http://saweria.co/demo" })
      )
    ).toBe("");
  });

  it("renders secure anchor with target=_blank and rel=noopener noreferrer", () => {
    const html = renderToStaticMarkup(
      createElement(DonationButton, { href: "https://saweria.co/demo" })
    );
    expect(html).toContain("Dukung Server");
    expect(html).toContain('href="https://saweria.co/demo"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });
});

describe("AdSlot rendering", () => {
  it("renders nothing when ads are disabled", () => {
    const html = renderToStaticMarkup(
      createElement(AdSlot, {
        placement: "below-result",
        enabled: false,
        mode: "affiliate",
        affiliate: {
          title: "Promo",
          description: "Diskon",
          ctaLabel: "Cek",
          href: "https://example.com/promo",
        },
      })
    );
    expect(html).toBe("");
  });

  it("renders nothing when affiliate URL is unsafe", () => {
    const html = renderToStaticMarkup(
      createElement(AdSlot, {
        placement: "above-footer",
        enabled: true,
        mode: "affiliate",
        affiliate: {
          title: "Promo",
          description: "Diskon",
          ctaLabel: "Cek",
          href: "javascript:alert(1)",
        },
      })
    );
    expect(html).toBe("");
  });

  it("renders clean Sponsor banner with rel=sponsored for valid affiliate mode", () => {
    const html = renderToStaticMarkup(
      createElement(AdSlot, {
        placement: "below-result",
        enabled: true,
        mode: "affiliate",
        affiliate: {
          title: "Editor Video Pro",
          description: "Edit video cepat di HP & laptop.",
          ctaLabel: "Lihat Promo",
          href: "https://example.com/editor",
        },
      })
    );
    expect(html).toContain("Sponsor");
    expect(html).toContain("Editor Video Pro");
    expect(html).toContain('href="https://example.com/editor"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer sponsored"');
  });

  it("renders sandboxed iframe only for valid https network ad slot", () => {
    expect(
      renderToStaticMarkup(
        createElement(AdSlot, {
          placement: "above-footer",
          enabled: true,
          mode: "network",
          network: { iframeSrc: "" },
        })
      )
    ).toBe("");

    const html = renderToStaticMarkup(
      createElement(AdSlot, {
        placement: "above-footer",
        enabled: true,
        mode: "network",
        network: {
          iframeSrc: "https://ad.a-ads.com/123456",
          title: "Slot Iklan A-Ads",
          minHeightPx: 90,
        },
      })
    );
    expect(html).toContain("<iframe");
    expect(html).toContain('src="https://ad.a-ads.com/123456"');
    expect(html).toContain('sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"');
    expect(html).toContain('referrerPolicy="no-referrer"');
  });
});


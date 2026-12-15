import "@southneuhof/loom-m3-core/styles/core.css";
import { page, userEvent } from "vitest/browser";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp, h, nextTick, ref } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import ImagePreview from "../ImagePreview.vue";
import ImagePreviewMulti from "../ImagePreviewMulti.vue";
import ViewTabs from "../../composites/ViewTabs.vue";

const apps: Array<ReturnType<typeof createApp>> = [];

async function settle() {
  await nextTick();
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  await nextTick();
}

function mount(
  component: any,
  props: Record<string, unknown> = {},
  slots: Record<string, () => unknown> = {},
) {
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({ render: () => h(component, props, slots) });
  app.mount(host);
  apps.push(app);
  return host;
}

afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount());
  document.body.innerHTML = "";
});

describe("shared primitive browser behavior", () => {
  it("dismisses ImagePreview and returns focus to its trigger", async () => {
    mount(ImagePreview, {
      imageURL: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
    });

    const trigger = page.getByRole("button", { name: "Preview image" });
    const dialog = page.getByRole("dialog");
    await trigger.click();
    await expect.element(dialog).toBeVisible();

    await userEvent.keyboard("{Escape}");
    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(trigger).toHaveFocus();
  });

  it("opens a custom image preview from its caption and returns focus to the trigger", async () => {
    mount(ImagePreview, {}, {
      trigger: () => [h("span", "Thumbnail"), h("span", "Caption")],
    });

    const trigger = page.getByRole("button", { name: /Thumbnail\s*Caption/ });
    await page.getByText("Caption", { exact: true }).click();
    await expect.element(page.getByRole("dialog")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect.element(trigger).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect.element(page.getByRole("dialog")).toBeVisible();
  });

  it("opens a multi-image preview from the keyboard and follows open prop changes", async () => {
    const open = ref(false);
    mount({
      render: () => h(ImagePreviewMulti, {
        images: [{ url: "/one.png", alt: "First image" }],
        isOpen: open.value,
        disableControls: true,
      }),
    });

    const trigger = page.getByRole("button", { name: "Preview image" });
    await userEvent.tab();
    await expect.element(trigger).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect.element(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Close image preview" }).click();
    open.value = true;
    await expect.element(page.getByRole("dialog")).toBeVisible();
    open.value = false;
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  });

  it("holds the first image while idle and lets the user move in both directions", async () => {
    const url = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    try {
      mount(ImagePreviewMulti, {
        images: [{ url, alt: "First image" }, { url: `${url}#second`, alt: "Second image" }],
        disableControls: true,
      });
      await vi.advanceTimersByTimeAsync(8_000);
      expect(page.getByRole("img", { name: "First image" }).element()).toBeVisible();

      await page.getByRole("button", { name: "Preview image" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("button", { name: "Next image" }).click();
      await expect.element(dialog.getByRole("img", { name: "Second image" })).toBeVisible();
      await dialog.getByRole("button", { name: "Previous image" }).click();
      await expect.element(dialog.getByRole("img", { name: "First image" })).toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });

  it("snaps the dragged pill to the nearest tab and ignores disabled targets", async () => {
    const selected = ref("table");
    const changes: string[] = [];
    mount({
      render: () => h(ViewTabs, {
        label: "Presentation",
        modelValue: selected.value,
        "onUpdate:modelValue": (value: string) => {
          changes.push(value);
          selected.value = value;
        },
        items: [
          { value: "table", label: "Table" },
          { value: "list", label: "List" },
          { value: "cards", label: "Cards" },
          { value: "map", label: "Map", disabled: true },
        ],
      }),
    });

    const list = page.getByRole("tab", { name: "List" });
    const cards = page.getByRole("tab", { name: "Cards" });
    await userEvent.dragAndDrop(list, cards);
    await expect.element(cards).toHaveAttribute("aria-selected", "true");
    await expect.element(cards).toHaveFocus();
    await userEvent.dragAndDrop(cards, page.getByRole("tab", { name: "Map" }));
    const { width, height } = cards.element().getBoundingClientRect();
    await userEvent.dragAndDrop(cards, cards, {
      sourcePosition: { x: width * 0.85, y: height / 2 },
      targetPosition: { x: width * 0.15, y: height / 2 },
    });
    await expect.element(list).toHaveFocus();
    expect(changes).toEqual(["cards", "list"]);
  });

  it("holds the head at the requested route until navigation succeeds or is cancelled", async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: ["/", "/files"].map(path => ({ path, component: { render: () => null } })),
    });
    await router.push("/");
    const items = [{ to: "/", label: "Overview" }, { to: "/files", label: "Files" }];
    const app = createApp({ render: () => h(ViewTabs, { label: "Workspace", items }) });
    app.use(router).mount(document.body.appendChild(document.createElement("div")));
    apps.push(app);
    const nav = page.getByRole("navigation").element();
    const position = () => getComputedStyle(nav.querySelector(".head")!).translate;
    const start = position();
    for (const allow of [false, true]) {
      let resolveGuard!: (allow: boolean) => void;
      const guard = new Promise<boolean>(resolve => { resolveGuard = resolve; });
      const remove = router.beforeEach(() => guard);
      await page.getByRole("link", { name: "Files" }).click();
      await settle();
      await Promise.all(nav.getAnimations({ subtree: true }).map(animation => animation.finished));
      const pending = position();
      expect(pending).not.toBe(start);
      resolveGuard(allow);
      await settle();
      await Promise.all(nav.getAnimations({ subtree: true }).map(animation => animation.finished));
      expect(position()).toBe(allow ? pending : start);
      remove();
    }
  });

  it("moves keyboard focus and selection without shifting the tabs", async () => {
    const host = document.createElement("div");
    host.style.setProperty("--md-ref-typeface-plain", "Arial, sans-serif");
    document.body.append(host);
    const model = ref("qa");
    const app = createApp({
      render: () =>
        h(ViewTabs, {
          modelValue: model.value,
          "onUpdate:modelValue": (value: string) => (model.value = value),
          items: [{ value: "qa", label: "QA" }, { value: "hsse", label: "Health and safety" }],
          label: "KPI category",
        }),
    });
    app.mount(host);
    apps.push(app);
    await settle();

    const first = page.getByRole("tab", { name: "QA" });
    const next = page.getByRole("tab", { name: "Health and safety" });
    await first.click();
    const left = next.element().getBoundingClientRect().left;
    await userEvent.keyboard("{ArrowRight}");
    await expect.element(next).toHaveFocus();
    await expect.element(next).toHaveAttribute("aria-selected", "true");
    await Promise.all(next.element().getAnimations().map(animation => animation.finished));
    expect(next.element().getBoundingClientRect().left).toBe(left);
  });
});

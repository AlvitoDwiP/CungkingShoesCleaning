export function openModal(html: string, maxWidth = "460px"): HTMLElement {
  let ov = document.getElementById("ov");
  if (!ov) {
    ov = document.createElement("div");
    ov.id = "ov";
    ov.innerHTML = `<div class="modal-card" id="modal" role="dialog" aria-modal="true"></div>`;
    document.body.appendChild(ov);
    ov.addEventListener("click", (e) => {
      if (e.target === ov) closeModal();
    });
  }
  const modal = document.getElementById("modal")!;
  modal.style.maxWidth = maxWidth;
  modal.innerHTML = html;
  ov.classList.add("open");
  return modal;
}

export function closeModal(): void {
  const ov = document.getElementById("ov");
  if (ov) ov.classList.remove("open");
}

export function confirmModal(opts: {
  title: string;
  message: string;
  confirmText?: string;
  danger?: boolean;
}): Promise<boolean> {
  return new Promise((resolve) => {
    openModal(
      `
      <h3>${opts.title}</h3>
      <p class="muted" style="margin:6px 0 18px;font-size:14px;line-height:1.5">${opts.message}</p>
      <div class="acts" style="justify-content:flex-end">
        <button class="btn sec" id="cm-no" type="button">Batal</button>
        <button class="btn ${opts.danger ? "danger" : ""}" id="cm-yes" type="button">${
          opts.confirmText || "Ya, Lanjutkan"
        }</button>
      </div>
    `,
      "420px"
    );

    document.getElementById("cm-no")!.onclick = () => {
      closeModal();
      resolve(false);
    };
    document.getElementById("cm-yes")!.onclick = () => {
      closeModal();
      resolve(true);
    };
  });
}

import { readStrings } from "./startup-failure";

export function appendUnsavedNotice(host: HTMLElement, marker = "data-awc-edit-retry"): HTMLButtonElement {
  const document = host.ownerDocument;
  const strings = readStrings(document);
  const notice = document.createElement("div");
  notice.setAttribute(marker, "");
  const status = document.createElement("span");
  status.setAttribute("role", "status");
  status.textContent = strings.unsavedInput;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = strings.retry;
  notice.append(status, button);
  host.after(notice);
  return button;
}

export function appendUnresolvedNotice(host: HTMLElement): HTMLElement {
  const notice = host.ownerDocument.createElement("div");
  notice.setAttribute("data-awc-edit-unresolved", "");
  notice.setAttribute("role", "status");
  notice.textContent = readStrings(host.ownerDocument).unsavedInput;
  host.after(notice);
  return notice;
}

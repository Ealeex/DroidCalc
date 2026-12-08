export function appendText(parent, className, value, tag = 'span') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = value;
  parent.append(element);
}

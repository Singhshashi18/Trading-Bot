// macOS JXA: visible UI only. No Notification Center database or private API.
const events = Application('System Events');
const process = events.processes.byName('NotificationCenter');
function attribute(element, name) {
  try { return element.attributes.byName(name).value(); } catch (_) { return ''; }
}
let budget = 2500;
function snapshot(element, depth) {
  if (depth > 16 || --budget < 0) return {};
  const node = {role: attribute(element, 'AXRole'), subrole: attribute(element, 'AXSubrole'),
    identifier: attribute(element, 'AXIdentifier'), value: attribute(element, 'AXValue'), children: []};
  try { node.children = element.uiElements().map(child => snapshot(child, depth + 1)); } catch (_) {}
  return node;
}
let windows = process.windows();
JSON.stringify({visible: windows.length > 0, children: windows.map(window => snapshot(window, 0))});

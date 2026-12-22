// diffTree of @lvce-editor/virtual-dom-worker 11.25.4, bundled because the development server doesn't resolve package names
var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// node_modules/@lvce-editor/constants/dist/parts/VirtualDomElements/VirtualDomElements.js
var VirtualDomElements_exports = {};
__export(VirtualDomElements_exports, {
  A: () => A,
  Abbr: () => Abbr,
  Article: () => Article,
  Aside: () => Aside,
  Audio: () => Audio,
  BlockQuote: () => BlockQuote,
  Br: () => Br,
  Button: () => Button,
  Canvas: () => Canvas,
  Circle: () => Circle,
  Cite: () => Cite,
  Code: () => Code,
  Col: () => Col,
  ColGroup: () => ColGroup,
  Data: () => Data,
  Dd: () => Dd,
  Defs: () => Defs,
  Del: () => Del,
  Div: () => Div,
  Dl: () => Dl,
  Dt: () => Dt,
  Ellipse: () => Ellipse,
  Em: () => Em,
  Figcaption: () => Figcaption,
  Figure: () => Figure,
  Footer: () => Footer,
  Form: () => Form,
  G: () => G,
  H1: () => H1,
  H2: () => H2,
  H3: () => H3,
  H4: () => H4,
  H5: () => H5,
  H6: () => H6,
  Head: () => Head,
  Header: () => Header,
  Hr: () => Hr,
  Html: () => Html,
  I: () => I,
  Iframe: () => Iframe,
  Img: () => Img,
  Input: () => Input,
  Ins: () => Ins,
  Kbd: () => Kbd,
  Label: () => Label,
  Li: () => Li,
  Line: () => Line,
  Main: () => Main,
  Meta: () => Meta,
  Nav: () => Nav,
  Ol: () => Ol,
  Option: () => Option,
  P: () => P,
  Path: () => Path,
  Polygon: () => Polygon,
  Polyline: () => Polyline,
  Pre: () => Pre,
  Progress: () => Progress,
  Quote: () => Quote,
  Rect: () => Rect,
  Reference: () => Reference,
  Root: () => Root,
  Search: () => Search,
  Section: () => Section,
  Select: () => Select,
  Span: () => Span,
  Strong: () => Strong,
  Style: () => Style,
  Svg: () => Svg,
  TBody: () => TBody,
  THead: () => THead,
  Table: () => Table,
  Td: () => Td,
  Text: () => Text,
  TextArea: () => TextArea,
  Tfoot: () => Tfoot,
  Th: () => Th,
  Time: () => Time,
  Title: () => Title,
  Tr: () => Tr,
  Ul: () => Ul,
  Use: () => Use,
  Video: () => Video
});
var Audio = 0;
var Button = 1;
var Col = 2;
var ColGroup = 3;
var Div = 4;
var H1 = 5;
var Input = 6;
var Kbd = 7;
var Span = 8;
var Table = 9;
var TBody = 10;
var Td = 11;
var Text = 12;
var Th = 13;
var THead = 14;
var Tr = 15;
var I = 16;
var Img = 17;
var Root = 0;
var Ins = 20;
var Del = 21;
var H2 = 22;
var H3 = 23;
var H4 = 24;
var H5 = 25;
var H6 = 26;
var Article = 27;
var Aside = 28;
var Footer = 29;
var Header = 30;
var Nav = 40;
var Section = 41;
var Search = 42;
var Dd = 43;
var Dl = 44;
var Figcaption = 45;
var Figure = 46;
var Hr = 47;
var Li = 48;
var Ol = 49;
var P = 50;
var Pre = 51;
var A = 53;
var Abbr = 54;
var Br = 55;
var Cite = 56;
var Data = 57;
var Time = 58;
var Tfoot = 59;
var Ul = 60;
var Video = 61;
var TextArea = 62;
var Select = 63;
var Option = 64;
var Code = 65;
var Label = 66;
var Dt = 67;
var Iframe = 68;
var Main = 69;
var Strong = 70;
var Em = 71;
var Style = 72;
var Html = 73;
var Head = 74;
var Title = 75;
var Meta = 76;
var Canvas = 77;
var Form = 78;
var BlockQuote = 79;
var Quote = 80;
var Circle = 81;
var Defs = 82;
var Ellipse = 83;
var G = 84;
var Line = 85;
var Path = 86;
var Polygon = 87;
var Polyline = 88;
var Rect = 89;
var Svg = 90;
var Use = 91;
var Progress = 92;
var Reference = 100;

// node_modules/@lvce-editor/virtual-dom-worker/dist/parts/PatchType/PatchType.js
var SetText = 1;
var Replace = 2;
var SetAttribute = 3;
var RemoveAttribute = 4;
var Add = 6;
var NavigateChild = 7;
var NavigateParent = 8;
var RemoveChild = 9;
var NavigateSibling = 10;
var SetReferenceNodeUid = 11;
var MultiNavigation = 18;

// node_modules/@lvce-editor/virtual-dom-worker/dist/parts/IsKey/IsKey.js
var isKey = (key) => {
  return key !== "type" && key !== "childCount";
};

// node_modules/@lvce-editor/virtual-dom-worker/dist/parts/VirtualDomDiffTree/CompareNodes.js
var isAttribute = (node, key) => {
  return Object.hasOwn(node, key) && isKey(key) && (node.type !== VirtualDomElements_exports.Reference || key !== "uid");
};
var compareAttributes = (oldNode, newNode, referenceChanged, patches) => {
  for (const key in newNode) {
    if (!isAttribute(newNode, key)) {
      continue;
    }
    if (referenceChanged || oldNode[key] !== newNode[key]) {
      patches.push({
        type: SetAttribute,
        key,
        value: newNode[key]
      });
    }
  }
  for (const key in oldNode) {
    if (!isAttribute(oldNode, key)) {
      continue;
    }
    if (!Object.hasOwn(newNode, key)) {
      patches.push({
        type: RemoveAttribute,
        key
      });
    }
  }
};
var compareNodes = (oldNode, newNode) => {
  if (oldNode.type !== newNode.type) {
    return null;
  }
  const patches = [];
  const referenceChanged = oldNode.type === VirtualDomElements_exports.Reference && oldNode.uid !== newNode.uid;
  if (referenceChanged) {
    patches.push({
      type: SetReferenceNodeUid,
      uid: newNode.uid
    });
  }
  if (oldNode.type === VirtualDomElements_exports.Text && newNode.type === VirtualDomElements_exports.Text) {
    if (oldNode.text !== newNode.text) {
      patches.push({
        type: SetText,
        value: newNode.text
      });
    }
    return patches;
  }
  compareAttributes(oldNode, newNode, referenceChanged, patches);
  return patches;
};

// node_modules/@lvce-editor/virtual-dom-worker/dist/parts/AppendNavigationPatch/AppendNavigationPatch.js
var isNavigationPatch = (patch) => {
  switch (patch.type) {
    case NavigateChild:
    case NavigateParent:
    case NavigateSibling:
      return true;
    default:
      return false;
  }
};
var getNavigationIndex = (patch) => {
  switch (patch.type) {
    case NavigateChild:
    case NavigateSibling:
      return patch.index;
    default:
      return 0;
  }
};
var appendNavigationPatch = (patches, type, index) => {
  const previousPatch = patches.at(-1);
  if (!previousPatch) {
    patches.push(type === NavigateParent ? { type } : { index, type });
    return;
  }
  if (previousPatch.type === MultiNavigation) {
    previousPatch.navigations.push(type, index);
    return;
  }
  if (isNavigationPatch(previousPatch)) {
    patches[patches.length - 1] = {
      navigations: [
        previousPatch.type,
        getNavigationIndex(previousPatch),
        type,
        index
      ],
      type: MultiNavigation
    };
    return;
  }
  patches.push(type === NavigateParent ? { type } : { index, type });
};

// node_modules/@lvce-editor/virtual-dom-worker/dist/parts/VirtualDomDiffTree/DiffTrees.js
var navigateToChild = (patches, currentChildIndex, index) => {
  if (currentChildIndex === -1) {
    appendNavigationPatch(patches, NavigateChild, index);
    return index;
  }
  if (currentChildIndex !== index) {
    appendNavigationPatch(patches, NavigateSibling, index);
  }
  return index;
};
var navigateToParent = (patches, currentChildIndex) => {
  if (currentChildIndex >= 0) {
    appendNavigationPatch(patches, NavigateParent, 0);
  }
  return -1;
};
var appendPatch = (patches, patch) => {
  switch (patch.type) {
    case MultiNavigation:
      for (let i = 0; i < patch.navigations.length; i += 2) {
        appendNavigationPatch(patches, patch.navigations[i], patch.navigations[i + 1]);
      }
      return;
    case NavigateChild:
    case NavigateSibling:
      appendNavigationPatch(patches, patch.type, patch.index);
      return;
    case NavigateParent:
      appendNavigationPatch(patches, patch.type, 0);
      return;
    default:
      patches.push(patch);
  }
};
var appendPatches = (patches, newPatches) => {
  for (const patch of newPatches) {
    appendPatch(patches, patch);
  }
};

// node_modules/@lvce-editor/virtual-dom-worker/dist/parts/VirtualDomDiffTree/DiffFlatTrees.js
var subtreeEnd = (nodes, index) => {
  let remaining = 1;
  while (remaining > 0 && index < nodes.length) {
    remaining += Math.max(0, Math.ceil(nodes[index].childCount || 0)) - 1;
    index++;
  }
  return index;
};
var rootCount = (nodes) => {
  let count = 0;
  for (let index = 0; index < nodes.length; index = subtreeEnd(nodes, index)) {
    count++;
  }
  return count;
};
var FlatTreeDiff = class {
  oldNodes;
  newNodes;
  oldIndex = 0;
  newIndex = 0;
  constructor(oldNodes, newNodes) {
    this.oldNodes = oldNodes;
    this.newNodes = newNodes;
  }
  skipUnchangedSubtree() {
    let { oldIndex } = this;
    let { newIndex } = this;
    let remaining = 1;
    while (remaining > 0) {
      const oldNode = this.oldNodes[oldIndex];
      if (!oldNode || oldNode !== this.newNodes[newIndex]) {
        return false;
      }
      remaining += Math.max(0, Math.ceil(oldNode.childCount || 0)) - 1;
      oldIndex++;
      newIndex++;
    }
    this.oldIndex = oldIndex;
    this.newIndex = newIndex;
    return true;
  }
  takeNewSubtree() {
    const start = this.newIndex;
    this.newIndex = subtreeEnd(this.newNodes, start);
    return this.newNodes.slice(start, this.newIndex);
  }
  diffExistingChild(patches, currentChildIndex, index) {
    if (this.skipUnchangedSubtree()) {
      return currentChildIndex;
    }
    const oldNode = this.oldNodes[this.oldIndex];
    const newNode = this.newNodes[this.newIndex];
    const nodePatches = compareNodes(oldNode, newNode);
    if (nodePatches === null) {
      const nextChildIndex2 = navigateToChild(patches, currentChildIndex, index);
      this.oldIndex = subtreeEnd(this.oldNodes, this.oldIndex);
      patches.push({ type: Replace, nodes: this.takeNewSubtree() });
      return nextChildIndex2;
    }
    this.oldIndex++;
    this.newIndex++;
    const childPatches = [];
    const oldChildCount = oldNode.childCount || 0;
    const newChildCount = newNode.childCount || 0;
    if (oldChildCount > 0 || newChildCount > 0) {
      this.diffChildren(oldChildCount, newChildCount, childPatches);
    }
    if (nodePatches.length === 0 && childPatches.length === 0) {
      return currentChildIndex;
    }
    const nextChildIndex = navigateToChild(patches, currentChildIndex, index);
    patches.push(...nodePatches);
    appendPatches(patches, childPatches);
    return nextChildIndex;
  }
  diffChildren(oldCount, newCount, patches) {
    let currentChildIndex = -1;
    const removals = [];
    for (let index = 0; index < Math.max(oldCount, newCount); index++) {
      const oldNode = index < oldCount ? this.oldNodes[this.oldIndex] : void 0;
      const newNode = index < newCount ? this.newNodes[this.newIndex] : void 0;
      if (!oldNode && !newNode) {
        break;
      }
      if (!oldNode) {
        currentChildIndex = navigateToParent(patches, currentChildIndex);
        patches.push({ type: Add, nodes: this.takeNewSubtree() });
      } else if (newNode) {
        currentChildIndex = this.diffExistingChild(patches, currentChildIndex, index);
      } else {
        removals.push(index);
        this.oldIndex = subtreeEnd(this.oldNodes, this.oldIndex);
      }
    }
    navigateToParent(patches, currentChildIndex);
    for (let index = removals.length - 1; index >= 0; index--) {
      patches.push({ type: RemoveChild, index: removals[index] });
    }
  }
  diffRoot(patches) {
    if (this.skipUnchangedSubtree()) {
      return;
    }
    const oldNode = this.oldNodes[0];
    const newNode = this.newNodes[0];
    const nodePatches = compareNodes(oldNode, newNode);
    if (nodePatches === null) {
      patches.push({ type: Replace, nodes: this.takeNewSubtree() });
      return;
    }
    this.oldIndex++;
    this.newIndex++;
    patches.push(...nodePatches);
    this.diffChildren(oldNode.childCount || 0, newNode.childCount || 0, patches);
  }
  diff(patches) {
    const oldRoots = rootCount(this.oldNodes);
    const newRoots = rootCount(this.newNodes);
    if (oldRoots === 1 && newRoots === 1) {
      this.diffRoot(patches);
    } else {
      this.diffChildren(oldRoots, newRoots, patches);
    }
  }
};
var diffFlatTrees = (oldNodes, newNodes, patches) => {
  new FlatTreeDiff(oldNodes, newNodes).diff(patches);
};

// node_modules/@lvce-editor/virtual-dom-worker/dist/parts/VirtualDomDiffTree/RemoveTrailingNavigationPatches.js
var removeTrailingNavigationPatches = (patches) => {
  while (patches.length > 0) {
    const patch = patches.at(-1);
    if (patch.type !== NavigateChild && patch.type !== NavigateParent && patch.type !== NavigateSibling && patch.type !== MultiNavigation) {
      break;
    }
    patches.pop();
  }
  return patches;
};

// node_modules/@lvce-editor/virtual-dom-worker/dist/parts/VirtualDomDiffTree/VirtualDomDiffTree.js
var diffTree = (oldNodes, newNodes) => {
  const patches = [];
  diffFlatTrees(oldNodes, newNodes, patches);
  return removeTrailingNavigationPatches(patches);
};
export {
  diffTree
};

window.__ModuleLoader__.load({ id: "@huanlin/dsh-plugin-tools-manager", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.ts
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);

// src/client/ToolsManagerPanel.tsx
var import_react = require("react");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");

// src/client/prefixTree.ts
function splitToolName(name) {
  const parts = name.split("__");
  if (parts.length > 1) {
    const result = [];
    for (let i = 0; i < parts.length; i++) {
      if (i === 0) {
        if (parts[i] !== "") result.push(parts[i]);
      } else if (i === parts.length - 1) {
        if (parts[i] !== "") result.push(parts[i]);
      } else {
        const sub2 = parts[i].split("_").filter((s) => s !== "");
        result.push(...sub2);
      }
    }
    return result;
  }
  const sub = name.split("_").filter((s) => s !== "");
  return sub.length > 0 ? sub : [name];
}
function buildPrefixTree(tools) {
  const root = { children: /* @__PURE__ */ new Map() };
  for (const tool of tools) {
    const segments = splitToolName(tool.name);
    let current = root;
    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      const isLast = i === segments.length - 1;
      if (isLast) {
        current.children.set(segment, {
          kind: "leaf",
          name: tool.name,
          description: tool.description,
          disabled: tool.disabled
        });
      } else {
        let child = current.children.get(segment);
        if (child === void 0 || child.kind === "leaf") {
          const branch = { children: /* @__PURE__ */ new Map() };
          child = { kind: "branch", prefix: segments.slice(0, i + 1).join("_"), label: segment, branch };
          current.children.set(segment, child);
        }
        if (child.kind === "branch") {
          current = child.branch;
        }
      }
    }
  }
  return convertBranchToNodes(root);
}
function convertBranchToNodes(branch) {
  const nodes = [];
  for (const [, child] of branch.children) {
    if (child.kind === "leaf") {
      nodes.push(child);
    } else {
      nodes.push({
        kind: "node",
        prefix: child.prefix,
        label: child.label,
        children: convertBranchToNodes(child.branch)
      });
    }
  }
  nodes.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "node" ? -1 : 1;
    const aLabel = a.kind === "node" ? a.label : a.name;
    const bLabel = b.kind === "node" ? b.label : b.name;
    return aLabel < bLabel ? -1 : aLabel > bLabel ? 1 : 0;
  });
  return nodes;
}
function collectLeafNames(node) {
  if (node.kind === "leaf") return [node.name];
  const names = [];
  for (const child of node.children) {
    names.push(...collectLeafNames(child));
  }
  return names;
}
function countLeaves(node) {
  if (node.kind === "leaf") {
    return { total: 1, disabled: node.disabled ? 1 : 0 };
  }
  let total = 0;
  let disabled = 0;
  for (const child of node.children) {
    const counts = countLeaves(child);
    total += counts.total;
    disabled += counts.disabled;
  }
  return { total, disabled };
}

// src/client/ToolsManagerPanel.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var sectionStyle = {
  display: "flex",
  flexDirection: "column",
  gap: 12,
  color: "var(--dsw-alias-label-primary)"
};
var introStyle = {
  margin: 0,
  fontSize: 14,
  lineHeight: "22px",
  color: "var(--dsw-alias-label-tertiary)"
};
var treeStyle = {
  margin: "8px 0 0",
  display: "flex",
  flexDirection: "column",
  gap: 1
};
var errorStyle = {
  margin: 0,
  fontSize: 12,
  lineHeight: "18px",
  color: "var(--dsw-alias-state-error-primary)"
};
var noteStyle = {
  margin: 0,
  fontSize: 12,
  lineHeight: "18px",
  color: "var(--dsw-alias-label-tertiary)"
};
var emptyStyle = {
  margin: "12px 0",
  fontSize: 14,
  color: "var(--dsw-alias-label-tertiary)"
};
var metaStyle = {
  fontSize: 11,
  lineHeight: "16px",
  color: "var(--dsw-alias-label-tertiary)",
  fontFamily: "ui-monospace, monospace"
};
var INDENT = 20;
function nodeHeaderStyle(depth) {
  return {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "5px 8px",
    cursor: "pointer",
    borderRadius: 6,
    userSelect: "none",
    marginLeft: depth * INDENT
  };
}
var nodeHeaderClass = "tm-node-header";
var nodeLabelStyle = {
  fontSize: 13,
  fontWeight: 600,
  color: "var(--dsw-alias-label-primary)",
  fontFamily: "ui-monospace, monospace"
};
var nodeActionsStyle = {
  display: "flex",
  alignItems: "center",
  gap: 6,
  marginLeft: "auto"
};
function leafRowStyle(depth) {
  return {
    display: "flex",
    alignItems: "flex-start",
    gap: 8,
    padding: "5px 8px",
    borderRadius: 6,
    marginLeft: depth * INDENT
  };
}
var leafRowClass = "tm-leaf-row";
var leafInfoStyle = {
  flex: 1,
  minWidth: 0
};
var leafNameStyle = {
  fontSize: 13,
  fontWeight: 500,
  color: "var(--dsw-alias-label-primary)",
  fontFamily: "ui-monospace, monospace",
  wordBreak: "break-all"
};
var leafDescStyle = {
  fontSize: 12,
  lineHeight: "18px",
  color: "var(--dsw-alias-label-tertiary)",
  marginTop: 2,
  wordBreak: "break-word",
  display: "-webkit-box",
  WebkitLineClamp: 2,
  WebkitBoxOrient: "vertical",
  overflow: "hidden"
};
var leafToggleStyle = {
  flexShrink: 0,
  display: "flex",
  alignItems: "center",
  gap: 6
};
function Chevron({ open }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    import_dsh_client_ui_primitives.IconChevronRightOutlineMedium,
    {
      size: 14,
      className: open ? "chevron-open" : "chevron-closed"
    }
  );
}
function ToolsManagerPanel(props) {
  if (props.view === "summary") {
    return "\u6309\u6765\u6E90\u63D2\u4EF6\u5206\u7EC4\u5217\u51FA\u5DF2\u6CE8\u518C\u5DE5\u5177\uFF0C\u652F\u6301\u5355\u4E2A\u6216\u6309\u524D\u7F00\u6279\u91CF\u542F\u505C\uFF1B\u7981\u7528\u7684\u5DE5\u5177\u5BF9\u6A21\u578B\u4E0D\u53EF\u89C1\u4E14\u6267\u884C\u88AB\u62D2\uFF0C\u8DE8\u4F1A\u8BDD\u6301\u4E45\u5316\u3002\u4EC5\u679A\u4E3E\u90E8\u7F72\u7EA7\uFF08\u5168\u5C40\u4F5C\u7528\u57DF\uFF09\u6CE8\u518C\u8868\uFF0C\u9884\u8BBE\u4F5C\u7528\u57DF\u4E0E PTC \u7ED1\u5B9A\u4E0D\u5217\u51FA\u3002";
  }
  if (props.form === void 0) {
    return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", { style: sectionStyle, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { style: introStyle, children: "\u5DE5\u5177\u542F\u505C\u5F53\u524D\u4E0D\u53EF\u7528\uFF1A\u8BE5\u884C\u5DF2\u505C\u7528\uFF0C\u6216 Host \u6682\u672A\u63D0\u4F9B\u5176\u914D\u7F6E\u3002\u8BF7\u5728\u63D2\u4EF6\u9875\u542F\u7528\u672C\u63D2\u4EF6\u7684\u884C\u540E\u91CD\u8BD5\u3002" }) });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ToolTreeCard, {});
}
function ToolTreeCard() {
  const [plugins, setPlugins] = (0, import_react.useState)([]);
  const [error, setError] = (0, import_react.useState)(void 0);
  const [loading, setLoading] = (0, import_react.useState)(true);
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [pendingTools, setPendingTools] = (0, import_react.useState)(/* @__PURE__ */ new Set());
  const refresh = (0, import_react.useCallback)(async () => {
    try {
      const res = await fetch("/tools-manager/api/list", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}"
      });
      const body = await res.json();
      if (body.ok === true && body.value !== void 0) {
        setPlugins(body.value.plugins);
        setError(void 0);
      } else {
        setError(body.error?.message ?? "\u52A0\u8F7D\u5931\u8D25");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setLoading(false);
    }
  }, []);
  (0, import_react.useEffect)(() => {
    void refresh();
  }, [refresh]);
  const toggleOne = (0, import_react.useCallback)(async (toolName, disabled) => {
    setBusy(true);
    setPendingTools((prev) => new Set(prev).add(toolName));
    setError(void 0);
    try {
      const res = await fetch("/tools-manager/api/set", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ toolName, disabled })
      });
      const body = await res.json();
      if (body.ok === true && body.value !== void 0) {
        setPlugins(body.value.plugins);
      } else {
        setError(body.error?.message ?? "\u5207\u6362\u5931\u8D25");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
      setPendingTools((prev) => {
        const next = new Set(prev);
        next.delete(toolName);
        return next;
      });
    }
  }, []);
  const toggleNode = (0, import_react.useCallback)(async (node) => {
    const names = collectLeafNames(node);
    if (names.length === 0) return;
    const toolMap = /* @__PURE__ */ new Map();
    for (const g of plugins) {
      for (const t of g.tools) toolMap.set(t.name, t.disabled);
    }
    const anyEnabled = names.some((n) => toolMap.get(n) !== true);
    const targetDisabled = anyEnabled;
    const toToggle = names.filter((n) => toolMap.get(n) !== targetDisabled);
    if (toToggle.length === 0) return;
    setBusy(true);
    setPendingTools((prev) => {
      const next = new Set(prev);
      for (const n of toToggle) next.add(n);
      return next;
    });
    setError(void 0);
    try {
      let lastBody;
      for (const name of toToggle) {
        const res = await fetch("/tools-manager/api/set", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ toolName: name, disabled: targetDisabled })
        });
        lastBody = await res.json();
        if (lastBody.ok !== true) {
          setError(lastBody.error?.message ?? `\u6279\u91CF\u5207\u6362\u5931\u8D25: ${name}`);
          break;
        }
      }
      if (lastBody?.ok === true && lastBody.value !== void 0) {
        setPlugins(lastBody.value.plugins);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
      setPendingTools((prev) => {
        const next = new Set(prev);
        for (const n of toToggle) next.delete(n);
        return next;
      });
    }
  }, [plugins]);
  const allTools = (0, import_react.useMemo)(() => {
    const tools = [];
    for (const g of plugins) tools.push(...g.tools);
    return tools;
  }, [plugins]);
  const tree = (0, import_react.useMemo)(() => buildPrefixTree(allTools), [allTools]);
  const totalTools = allTools.length;
  const disabledCount = allTools.filter((t) => t.disabled).length;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { style: sectionStyle, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { style: introStyle, children: "\u6309\u5DE5\u5177\u540D\u524D\u7F00\u5206\u7EC4\u7684\u53EF\u6298\u53E0\u6811\u3002\u70B9\u51FB\u8282\u70B9\u5C55\u5F00/\u6298\u53E0\uFF0C\u5185\u90E8\u8282\u70B9\u652F\u6301\u6279\u91CF\u542F\u505C\u5B50\u5DE5\u5177\u3002\u7981\u7528\u7684\u5DE5\u5177\u5BF9\u6A21\u578B\u4E0D\u53EF\u89C1\u4E14\u6267\u884C\u88AB\u62D2\uFF0C\u8DE8\u4F1A\u8BDD\u6301\u4E45\u5316\u3002" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { style: noteStyle, children: "\u4EC5\u5217\u51FA\u90E8\u7F72\u7EA7\uFF08\u5168\u5C40\u4F5C\u7528\u57DF\uFF09\u5DE5\u5177\u6CE8\u518C\u8868\uFF1Aagent/\u9884\u8BBE\u4F5C\u7528\u57DF\u6CE8\u518C\u7684\u5DE5\u5177\u4E0E PTC \u6839\u6CE8\u518C\u8868\u4E0B\u7684\u7ED1\u5B9A\u65E0\u6CD5\u679A\u4E3E\uFF08PTC \u6839\u53EA\u66B4\u9732 run_code\uFF09\uFF0C\u56E0\u6B64\u67D0\u4E9B\u9884\u8BBE\u4E0B\u672C\u6811\u53EF\u80FD\u4E0D\u5B8C\u6574\u3002" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { style: metaStyle, children: [
      "\u5171 ",
      plugins.length,
      " \u4E2A\u63D2\u4EF6 \xB7 ",
      totalTools,
      " \u4E2A\u5DE5\u5177 \xB7 ",
      disabledCount,
      " \u4E2A\u5DF2\u7981\u7528"
    ] }),
    error !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { style: errorStyle, children: error }),
    loading ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { style: introStyle, children: "\u52A0\u8F7D\u4E2D\u2026" }) : totalTools === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { style: emptyStyle, children: "\u5F53\u524D\u6CA1\u6709\u53EF\u679A\u4E3E\u7684\u5DE5\u5177\uFF08\u90E8\u7F72\u7EA7\u5DE5\u5177\u6CE8\u518C\u8868\u4E3A\u7A7A\uFF09\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: treeStyle, children: tree.map((node) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      TreeEntry,
      {
        node,
        depth: 0,
        pendingTools,
        busy,
        onToggleTool: toggleOne,
        onToggleNode: toggleNode
      },
      node.kind === "node" ? node.prefix : node.name
    )) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { children: `
        .chevron-closed { transition: transform 0.15s ease; transform: rotate(0deg); }
        .chevron-open { transition: transform 0.15s ease; transform: rotate(90deg); }
        .tm-node-header:hover { background: var(--dsw-alias-bg-module-platform, rgba(0,0,0,0.04)); }
        .tm-leaf-row:hover { background: var(--dsw-alias-bg-module-platform, rgba(0,0,0,0.04)); }
      ` })
  ] });
}
function TreeEntry(props) {
  const { node, depth, pendingTools, busy, onToggleTool, onToggleNode } = props;
  if (node.kind === "leaf") {
    const pending = pendingTools.has(node.name);
    return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: leafRowStyle(depth), className: leafRowClass, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: leafInfoStyle, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: leafNameStyle, children: node.name }),
        node.description ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: leafDescStyle, children: node.description }) : null
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: leafToggleStyle, children: [
        node.disabled ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Pill, { children: "\u5DF2\u7981\u7528" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Pill, { active: true, children: "\u5DF2\u542F\u7528" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          import_dsh_client_ui_primitives.Button,
          {
            onClick: () => onToggleTool(node.name, !node.disabled),
            disabled: busy && pending,
            children: node.disabled ? "\u542F\u7528" : "\u7981\u7528"
          }
        )
      ] })
    ] });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    PrefixNodeEntry,
    {
      node,
      depth,
      pendingTools,
      busy,
      onToggleTool,
      onToggleNode
    }
  );
}
function PrefixNodeEntry(props) {
  const { node, depth, pendingTools, busy, onToggleTool, onToggleNode } = props;
  const [open, setOpen] = (0, import_react.useState)(depth < 1);
  if (node.kind !== "node") return null;
  const counts = countLeaves(node);
  const allDisabled = counts.disabled === counts.total;
  const anyEnabled = counts.disabled < counts.total;
  const nodePending = collectLeafNames(node).some((n) => pendingTools.has(n));
  const statusPill = allDisabled ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.Pill, { children: "\u5168\u90E8\u5DF2\u7981\u7528" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_dsh_client_ui_primitives.Pill, { active: true, children: [
    counts.total - counts.disabled,
    "/",
    counts.total
  ] });
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
      "div",
      {
        style: nodeHeaderStyle(depth),
        className: nodeHeaderClass,
        onClick: () => setOpen(!open),
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Chevron, { open }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: nodeLabelStyle, children: node.label }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: nodeActionsStyle, children: [
            statusPill,
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              import_dsh_client_ui_primitives.Button,
              {
                onClick: (e) => {
                  e.stopPropagation();
                  onToggleNode(node);
                },
                disabled: busy && nodePending,
                children: anyEnabled ? "\u5168\u90E8\u7981\u7528" : "\u5168\u90E8\u542F\u7528"
              }
            )
          ] })
        ]
      }
    ),
    open && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 1 }, children: node.children.map((child) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      TreeEntry,
      {
        node: child,
        depth: depth + 1,
        pendingTools,
        busy,
        onToggleTool,
        onToggleNode
      },
      child.kind === "node" ? child.prefix : child.name
    )) })
  ] });
}

// src/client/row-config-key.ts
var PACKAGE_NAME = "@huanlin/dsh-plugin-tools-manager";
var ENTRY_ID = "tools-manager";
var ROW_KEY = `${PACKAGE_NAME}#${ENTRY_ID}`;

// src/client/index.ts
var inject = ["slots", "configForms"];
function apply(ctx) {
  ctx.effect(
    () => ctx.configForms.whileServed([ENTRY_ID], () => ctx.slots.inject("plugins.row.config", function* () {
      yield ctx.slots.register({
        name: "plugins.row.config",
        key: ROW_KEY,
        inject: () => ({})
      }, ToolsManagerPanel);
    })),
    "tools-manager: plugin row config"
  );
}
return module.exports; } });

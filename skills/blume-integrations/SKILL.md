---
name: blume-integrations
description: "Use when configuring Blume documentation sites with @tai-kun/blume-integrations. Covers installation, routeByBrowserLanguage locale redirection, typeTableDetailsIds anchor markers and styling, and configuration best practices."
---

# @tai-kun/blume-integrations

## Overview

`@tai-kun/blume-integrations` provides two Astro integrations for documentation sites built with Blume. It is ESM-only (`"type": "module"`), sets `"sideEffects": false`, and runs on Node.js `>=22.0.0`.

- `routeByBrowserLanguage`: Redirects visitors to the appropriate language page based on saved locale preference or browser language settings.
- `typeTableDetailsIds`: Adds `id` attributes and anchor links to `<details>` rows rendered by Blume's `TypeTable`.

## Installation

```sh
npm i @tai-kun/blume-integrations
```

Peer dependencies `astro >=7.0.0` and `blume ^2.0.0` are required.

## Imports

The package root exposes only named exports. Default imports cannot be used.

```ts
import { routeByBrowserLanguage, typeTableDetailsIds } from "@tai-kun/blume-integrations";
```

## Basic Usage

Register the integrations in your Blume configuration file:

```ts
import { routeByBrowserLanguage, typeTableDetailsIds } from "@tai-kun/blume-integrations";
import { defineConfig } from "blume";

export default defineConfig({
  integrations: [routeByBrowserLanguage(), typeTableDetailsIds()],
});
```

## `routeByBrowserLanguage` Specification

### How It Works

1. Registers a `post`-order Astro middleware that injects `<script data-locale-redirect>` immediately before `</head>` in default-locale HTML responses. It leaves the response unchanged when no non-default locale exists for the page, when the route is `hidden`, when the response is not HTML, or when the status code has no body (`101`, `204`, `205`, or `304`).
2. The client-side script selects a locale in the following priority order and, if it differs from the default locale, redirects via `window.location.replace()` while preserving the query string and hash:
   1. `localStorage.getItem("blume-locale")` (ignored if storage access is denied)
   2. `navigator.languages` (case-insensitive exact match or `<locale>-` prefix match)
   3. Blume's configured `fallbackLocale` (when available for that page)
   4. `"en"` (when available for that page)
   5. The first available locale for that page (or `defaultLocale`)
3. When Astro's `i18n.defaultLocale` is set and `i18n.routing.prefixDefaultLocale` is not `true` (meaning the default locale prefix is hidden), the integration also injects a prerendered `/${defaultLocale}/[...slug]` redirect route. That page redirects to the canonical unprefixed URL and displays a fallback link for AI agents and clients without JavaScript.

## `typeTableDetailsIds` Specification

### Marker Syntax

Prefix a row's `type` in Blume's `TypeTable` with `[#<id>]`:

```astro
<TypeTable
  type={{
    label: {
      type: "[#prop-label]string",
      required: true,
    },
  }}
/>
```

### Rendered Output

A `post`-order Astro middleware transforms `<details>` elements with the `group/tt` class as follows:

- Adds `id="prop-label"` to `<details>` (existing `id` attributes are never overwritten).
- Wraps the property name in `<a class="blume-type-table-details-link" href="#prop-label">label</a>`.
- Strips `[#prop-label]` from the type cell and from `<code>` and `<a>` elements in the details body.
- When at least one row is transformed on a page, injects `<style data-blume-type-table-details-ids>` immediately before `</head>` so `.blume-type-table-details-link` inherits `color`, `cursor`, `font`, and `text-decoration`.
- Leaves rows without a marker untouched. Marker IDs cannot contain whitespace or `]`.

## Best Practices

### 1. Keep Astro and Blume i18n settings aligned when using `routeByBrowserLanguage`

Injecting the prefixed default-locale redirect route (`/${defaultLocale}/...`) checks Astro's `i18n.defaultLocale` and `i18n.routing.prefixDefaultLocale`, while the generated redirect paths read `i18n.hideDefaultLocalePrefix` from `blume:data`. Keep default locale and prefix settings consistent across both configurations.

### 2. Place unique, prefixed IDs at the start of `type` in `typeTableDetailsIds`

Markers are recognized only at the beginning of the `type` string. Use a consistent prefix such as `prop-` or `option-` so row IDs do not collide with heading IDs or other rows on the same page.

### 3. Target `.blume-type-table-details-link` when customizing link styles

`typeTableDetailsIds` assigns the `blume-type-table-details-link` class and inherits surrounding typography by default. Add CSS rules targeting this class when you want custom hover underlines or link colors.

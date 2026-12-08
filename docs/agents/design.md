# Design authority

For a visual or accessibility change, find the affected surface in the
[design prototypes](../../design-prototype/) and inspect each available theme.
For example, use the active-notification prototypes for its Stop control and
the loading-error prototypes for retry feedback. Use the home prototypes for
the map. Read the [design guide](../../DESIGN.md) for shared conventions and
for surfaces without a matching prototype.

The rendered prototype is authoritative for its surface and theme. Interpret its design intent: color, typography, spacing,
borders, shapes, sizing, alignment, element position, visual hierarchy, and page
architecture. Its programming implementation and behavior, including
functions, variables, event handling, and other logic, are not authoritative and
must not be copied or treated as application requirements.

Only the user may modify or override the design prototypes. Agents must not edit
them. When a theme's prototype and `DESIGN.md` differ on a visual decision, follow
that theme's prototype. Use `DESIGN.md` for complementary guidance where the
prototypes are silent. These sources take precedence over local component, hook,
or constants guidance when design rules conflict.

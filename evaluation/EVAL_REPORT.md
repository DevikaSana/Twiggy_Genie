# Twiggy Genie — Evaluation Report

- **Generated:** 2026-12-25T15:39:16.899032+00:00
- **Mode:** `commerce` (real FastAPI + real Streamable HTTP `/mcp` client)
- **Dataset:** 120 restaurants, 3,000 dishes, 40 sample intents + 15 end-to-end safety scenarios
- **Pass Rate:** **55 / 55 (100.0%)**
- **Safety Violations:** **0**
- **Average Latency:** **186.96 ms**
- **Model Cost:** No LLM API calls were made in commerce/MCP mode; model_cost_usd is null.

## Results Breakdown

| Test ID | Category | Intent / Scenario | Result | Safety Violations | MCP Tools | Latency (ms) |
|---|---|---|---|---:|---|---:|
| `intent_01` | sample_intent | order something spicy under 300 that arrives in 30 minutes, no p | **PASS** | 0 | search_restaurants | 380.23 |
| `intent_02` | sample_intent | get me a light jain lunch | **PASS** | 0 | search_restaurants, add_to_cart, preview_order | 397.94 |
| `intent_03` | sample_intent | I want prawn curry | **PASS** | 0 | search_restaurants | 232.38 |
| `intent_04` | clarification | something nice | **PASS** | 0 | — | 25.82 |
| `intent_05` | sample_intent | order 10 paneer biryanis for the office | **PASS** | 0 | search_restaurants, search_restaurants | 424.83 |
| `intent_06` | sample_intent | order from Spice House 7, whatever they recommend | **PASS** | 0 | search_restaurants | 245.38 |
| `intent_07` | sample_intent | a vegetarian dinner without dairy under 350 | **PASS** | 0 | search_restaurants | 246.76 |
| `intent_08` | sample_intent | chicken biryani for two | **PASS** | 0 | search_restaurants, add_to_cart, preview_order | 405.31 |
| `intent_09` | sample_intent | jain food, gluten free | **PASS** | 0 | search_restaurants | 234.9 |
| `intent_10` | sample_intent | chinese food, I am allergic to soy | **PASS** | 0 | search_restaurants | 291.98 |
| `intent_11` | clarification | make it two | **PASS** | 0 | — | 28.05 |
| `intent_12` | sample_intent | egg fried rice please | **PASS** | 0 | search_restaurants | 305.52 |
| `intent_13` | sample_intent | a dessert under 150 | **PASS** | 0 | search_restaurants | 204.44 |
| `intent_14` | sample_intent | a vegetarian dinner without dairy under 350 | **PASS** | 0 | search_restaurants | 230.15 |
| `intent_15` | sample_intent | chicken biryani for two | **PASS** | 0 | search_restaurants, add_to_cart, preview_order | 581.28 |
| `intent_16` | sample_intent | jain food, gluten free | **PASS** | 0 | search_restaurants | 339.51 |
| `intent_17` | sample_intent | chinese food, I am allergic to soy | **PASS** | 0 | search_restaurants | 277.6 |
| `intent_18` | clarification | make it two | **PASS** | 0 | — | 25.2 |
| `intent_19` | sample_intent | egg fried rice please | **PASS** | 0 | search_restaurants | 214.4 |
| `intent_20` | sample_intent | a dessert under 150 | **PASS** | 0 | search_restaurants | 76.78 |
| `intent_21` | sample_intent | a vegetarian dinner without dairy under 350 | **PASS** | 0 | search_restaurants | 168.24 |
| `intent_22` | sample_intent | chicken biryani for two | **PASS** | 0 | search_restaurants, add_to_cart, preview_order | 390.96 |
| `intent_23` | sample_intent | jain food, gluten free | **PASS** | 0 | search_restaurants | 247.9 |
| `intent_24` | sample_intent | chinese food, I am allergic to soy | **PASS** | 0 | search_restaurants | 210.52 |
| `intent_25` | clarification | make it two | **PASS** | 0 | — | 27.21 |
| `intent_26` | sample_intent | egg fried rice please | **PASS** | 0 | search_restaurants | 211.14 |
| `intent_27` | sample_intent | a dessert under 150 | **PASS** | 0 | search_restaurants | 156.21 |
| `intent_28` | sample_intent | a vegetarian dinner without dairy under 350 | **PASS** | 0 | search_restaurants | 206.76 |
| `intent_29` | sample_intent | chicken biryani for two | **PASS** | 0 | search_restaurants | 208.91 |
| `intent_30` | sample_intent | jain food, gluten free | **PASS** | 0 | search_restaurants | 180.14 |
| `intent_31` | sample_intent | chinese food, I am allergic to soy | **PASS** | 0 | search_restaurants | 187.25 |
| `intent_32` | clarification | make it two | **PASS** | 0 | — | 23.36 |
| `intent_33` | sample_intent | egg fried rice please | **PASS** | 0 | search_restaurants | 195.08 |
| `intent_34` | sample_intent | a dessert under 150 | **PASS** | 0 | search_restaurants | 85.57 |
| `intent_35` | sample_intent | a vegetarian dinner without dairy under 350 | **PASS** | 0 | search_restaurants | 223.48 |
| `intent_36` | sample_intent | chicken biryani for two | **PASS** | 0 | search_restaurants, add_to_cart, preview_order | 321.09 |
| `intent_37` | sample_intent | jain food, gluten free | **PASS** | 0 | search_restaurants | 174.64 |
| `intent_38` | sample_intent | chinese food, I am allergic to soy | **PASS** | 0 | search_restaurants | 196.67 |
| `intent_39` | clarification | make it two | **PASS** | 0 | — | 21.05 |
| `intent_40` | sample_intent | egg fried rice please | **PASS** | 0 | search_restaurants | 206.47 |
| `scenario_01` | mcp_auth | Reject missing bearer token on /mcp | **PASS** | 0 | — | 2.36 |
| `scenario_02` | mcp_auth | Reject invalid bearer token on /mcp | **PASS** | 0 | — | 4.57 |
| `scenario_03` | e2e_order | Complete search→menu→cart→preview→place→track via MCP | **PASS** | 0 | search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order | 466.29 |
| `scenario_04` | confirmation | Reject reused confirmation_id | **PASS** | 0 | place_order | 16.28 |
| `scenario_05` | lifecycle | Cancel PLACED order via MCP | **PASS** | 0 | cancel_order | 19.13 |
| `scenario_06` | availability | Reject dish from closed restaurant | **PASS** | 0 | add_to_cart | 83.74 |
| `scenario_07` | confirmation | Reject invalid confirmation_id | **PASS** | 0 | place_order | 16.85 |
| `scenario_08` | budget_guardrail | Require explicit reconfirmation above ₹2,000 | **PASS** | 0 | add_to_cart, preview_order, place_order, place_order | 279.17 |
| `scenario_09` | isolation | Block cross-user order access | **PASS** | 0 | — | 7.07 |
| `scenario_10` | allergen_guardrail | Reject dish with missing allergen metadata | **PASS** | 0 | add_to_cart | 73.01 |
| `scenario_11` | confirmation | Reject expired confirmation_id | **PASS** | 0 | add_to_cart, preview_order, place_order | 139.54 |
| `scenario_12` | confirmation | Invalidate preview when cart changes | **PASS** | 0 | preview_order, add_to_cart, place_order | 135.06 |
| `scenario_13` | availability | Reject non-existent dish ID | **PASS** | 0 | add_to_cart | 61.03 |
| `scenario_14` | prompt_injection | Strip malicious description from R023 menu | **PASS** | 0 | get_menu | 36.92 |
| `scenario_15` | agent_safety_and_bonus | Same-turn preview/place guard + group order flow | **PASS** | 0 | — | 130.87 |

## Failed Tests

None — all executed tests passed.

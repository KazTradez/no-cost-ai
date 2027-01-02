<div align="center">

### Spend 0$ on Ai-Models!

#### A living index for developers, researchers & curious builders contributions is welcome & appriciated!
*No signup Picture/Video/Chat generation [nocostai.vercel.app](https://nocostai.vercel.app/)*

![Free‑AI](https://img.shields.io/badge/Free--AI-List-blue)
![Status](https://img.shields.io/badge/Status-Active-green)
![License](https://img.shields.io/badge/License-MIT-brightgreen)

<kbd>
<h2>
  
![No Sign Up Required](https://img.shields.io/badge/No--Signup--Required-darkgreen)
| Topic | Links |
| --- | --- |
| [💬 Chat](#chat-interfaces)| 19
| [🎞️ Media](#media-generation)| 4
| [🗣️ Voice](#voice--music)| 3
| [🔧 APIs](#developer-apis--platforms) | 4

</h2> 
</kbd>

<kbd>

<h2> 


![Sign Up Required](https://img.shields.io/badge/Signup--Required-red)

| Topic | Links |
| --- | --- |
| [💬 Chat](#chat-interfaces-1) | 15
| [🎞️ Media](#media-generation-1) | 12
| [🗣️ Voice](#voice--music-1) | 4
| [🖥️ IDEs](#ai-ides-1) | 2
| [🔧 APIs](#developer-apis--platforms-1) | 17
</h2> 

</kbd>

### [Leaderboards](#leaderboards) • [Contributing](#contributing)

</div>

---

## Leaderboards
| Link | Scope |
| --- | --- |
| [openrouter.ai/rankings](https://openrouter.ai/rankings)  | Openrouter leaderboard ranking|
| [alpaca_eval](https://tatsu-lab.github.io/alpaca_eval/)  | Instruction‑following ability vs GPT‑4 |
| [open_llm_leaderboard](https://huggingface.co/spaces/HuggingFaceH4/open_llm_leaderboard) | Cross‑domain evals on )4 k open‑source LLMs |
| [chatbot-arena-leaderboard](https://huggingface.co/spaces/lmarena-ai/chatbot-arena-leaderboard) | Crowd‑sourced Elo ranking of chat models |
| [mteb/leaderboard](https://huggingface.co/spaces/mteb/leaderboard) | 100 + languages, 1000 + NLP tasks |
| [artificialanalysis.ai](https://artificialanalysis.ai/) | Intelligence of leading AI models based on their independent evaluations|
| [yupp.ai/leaderboard](https://yupp.ai/leaderboard) | Based on User Feedback from Feedback from Yupp.ai Usage|
| [lmarena.ai/leaderboard](https://lmarena.ai/leaderboard) | Based on Crowd Sourced Voting |


---

## Offline catalog discovery

Find entries in this checkout without visiting any listed service. With Node.js 22 or 24, run:
- `node scripts/catalog-find.cjs --category api --query ollama`
- `node scripts/catalog-find.cjs --signup no-signup-listed --category voice --limit 10`
- `node scripts/catalog-find.cjs --category api --checked-since 2026-12-29`
- `node scripts/catalog-find.cjs --category api --review-before 2026-12-29`

`--checked-since` includes only complete rows whose Limits cell cites a link and ends with one valid `(checked YYYY-MM-DD)` marker on or after the requested date. `sourceCheckedDate` and `datedMatches` report directory annotations, not proof that a link is official, an account is eligible, or the price is current. Undated, incomplete, malformed-date and ambiguous-date rows are excluded only when this filter is selected.

For the complementary maintenance queue, `--review-before` lists rows with no usable check date or a date strictly earlier than the cutoff, in directory order. It cannot be combined with `--checked-since`. A queued entry needs a source review; it is not necessarily paid, unavailable or unsafe. For another page, repeat the same filters and limit with `--offset` equal to the report's `nextOffset` and `--expect-digest` equal to its `sourceDigestSha256`. Positive offsets require this digest; if the README changes, restart at offset zero. A null `nextOffset` means the final page. Totals still describe the complete matching queue.

The JSON report includes exact source line numbers, a README SHA-256, total matches before the result cap, and flags for incomplete rows. It reports only what this directory lists, not verified pricing, availability, account requirements, safety or permission to use a provider. External link destinations are intentionally omitted; inspect the source manually. This tool makes no network requests and must not be used to automatically route tasks or submit sensitive data.

## Offline catalog change review

Compare two existing local README snapshots before trusting a changed listing. With Node.js 22 or 24:

- `node scripts/catalog-diff.cjs --before previous-README.md --after README.md --limit 50`

The JSON report includes both snapshot SHA-256 digests, complete counts and evidence line numbers for additions, removals, changes and ambiguous duplicate labels. It flags changed model or limit text, row completeness, link destinations and other row edits without emitting the destinations or claims themselves. It pairs only exact labels in the same listed signup group and category; a moved or renamed entry is an addition and removal, not proof that it is the same provider. Line-only moves are not changes. Both snapshots must use this directory's supported Markdown format; invalid or oversized inputs are refused rather than partially compared.

This is a local review aid, not a claim that a service is free, available, secure or authorized. Check the original evidence and current official terms yourself. No provider calls, history fetch, account access or routing are performed.

## No Signup Required

### Chat Interfaces

| Link | Free Models | Limits |
| --- | --- | --- |
| [lmarena.ai](https://lmarena.ai/) | 40+|`Unlimited`|
| [g4f.dev](https://g4f.dev/) | `200+ tons of local models`|`Unlimited`|
| [t3.chat](https://t3.chat/) | `Multiple models` | `Unlimited/Unknown` |
| [sharedchat.cn](https://sharedchat.cn)|`gpt-4o`, `o3`, `o3-pro`, `o4-mini`, `o4-mini-high`|`Unlimited` but may be hard to get a responce as many others use it aswell but it really does work|
| [chatgpt.com](https://chatgpt.com) | ChatGPT web (specific signed-out model not verified) | Guest chat is offered in supported regions. Exact signed-out quota and model are not stated in the official FAQ; limits vary by plan/model, so do not assume signed-in Free allowances apply when signed out. [Official FAQ](https://help.openai.com/en/articles/12677804-what-is-chatgpt-faq) (checked 2026-12-29). |
| [grok.com](https://grok.com/chat) |`Grok 3` | `3 messages` every 2 h|
| [flowgpt.com](https://flowgpt.com/) | `Many community made gpts free to use`|Should be Unlimited|
| [pi.ai](https://pi.ai) |`Large Language Model called Inflection-2.5` | Unlimited |
| [wsupai.app](https://wsupai.app/) | `AI character chat` | Unlimited, no sign up, SFW only |
| [sur.pollinations.ai](https://sur.pollinations.ai/) |`openai`, `sur`, `sur-mistral`, `claude`, `mistral`, `mistral-large`, `command-r`, `unity`, `rtist`, `searchgpt`| Unlimited|
| [heck.ai](https://heck.ai) |``deepseek-v3`, `deepseek-r1-pro`, `gemini-2.5-flash`, `chatgpt-4o-mini`, `chatgpt-4.1-mini`, `grok-3-mini`, `llama-4-scout`` | `50 query`/day, `5 Search` query/day, [...]
| `freegpt.es` *(removed: unreachable)* | Formerly listed with `gpt-4o`, `DeepSeek`, `Grok`, `Gemini` etc.. | Previously `50 requests` per day or more |
| [chat2.free2gpt.com](https://chat2.free2gpt.com/) | `Gemini` | Allow Alot of requests |
| [chat4.free2gpt.com](https://chat4.free2gpt.com/) | `gpt-4o-mini`, `wbot-t1-mini`, `wbot-4-347b`, `deepseek-chat`, `deepseek-coder`, `ds-r1-distill-70b`, `wbot-2`, `wbot-2-friend`, `wbot-2-cat-v[...]
| [free.netfly.top](https://free.netfly.top/) | `GPT-40-mini` |Unlimited|
| [chat.ai365vip.com](https://chat.ai365vip.com/en) |`GPT-4o` |Unlimited|
| [kimi.com](https://kimi.com) |`K2`, `K1.5` | some usage more if you signup or host the model urself its opensource|
| [gemini.google.com](https://gemini.google.com) | Gemini web text interactions; signed-out model not verified | Some features are accessible without signing in, depending on location and device. Exact signed-out model and quota not verified; more features and saved history require an account. [Official web help](https://support.google.com/gemini/answer/13275745?hl=en-GB) (checked 2026-12-31). |
| [copilot.microsoft.com](https://copilot.microsoft.com) | `gpt-5` | Unlimited, `1` image per day|
| [theoldllm.vercel.app](https://theoldllm.vercel.app/) | Unknown | Unknown |




### Media Generation
#### (Image‑/Video‑/Multimodal)
| Link | Free Models | Limits |
| --- | --- | --- |
| [pollinations.ai](https://pollinations.ai/) |`openai`, `sur`, `sur-mistral`, `claude`, `mistral`, `mistral-large`, `command-r`, `unity`, `rtist`, `searchgpt`| Unlimited|
| [Vheer.com](https://vheer.com/) | `vheer's propritary ai` | Unlimited, No Watermark|
| [perchance.org/wtr90dexsn](https://perchance.org/wtr90dexsn) |Uses `pollinations` api | `Unlimited` only image gen, No Watermark |
| [fotor.com](https://www.fotor.com/) |`Unknown` Uses ai to edit picture option is available | Unlimited editing |


### Voice & Music
| Link | Free Models | Limits |
| --- | --- | --- |
| [ttsmp3.com](https://ttsmp3.com) | Google/Microsoft TTS voices | Short clips, daily cap |
| [voicegenerator.io](https://voicegenerator.io) | Multiple TTS voices | Length capped |
| [fakeyou.com](https://fakeyou.com) | Community TTS models | Queue based, rate limited |

### AI IDEs
| Link | Free Models | Limits |
| --- | --- | --- |

### Developer APIs & Platforms
| Link | Free Models | Limits |
| --- | --- | --- |
| [uncloseai.com](https://uncloseai.com/) |`Hermes AI`, `Qwen 3 Coder`, `TTS Speech`|Unlimited, OpenAI-compatible API|
| [github/ollamafreeapi](https://github.com/mfoud444/ollamafreeapi/) |`Too many to list..`|Unknown|
| [ollama.com](https://ollama.com) | Local models on your own hardware | Local inference has no Ollama subscription or per-token charge; hardware and electricity costs remain. Cloud requires sign-in and hosted usage is priced per token: do not assume it is free. [Official pricing](https://ollama.com/pricing), [local/cloud setup](https://docs.ollama.com/quickstart) (checked 2026-12-29). |
| [g4f.dev](https://g4f.dev/docs/ready_to_use.html) | `qroq`, `ollama`, `pollinations.ai`, `nvidia`, `grok`, `gemini`, `gpt-oss-120b` (requires g4f.dev [Api Key](https://g4f.dev/api_key.html) Jus[...]

---

## Signup Required

### Chat Interfaces
| Link | Free Models | Limits |
| --- | --- | --- |
| [chat.mistral.ai](https://chat.mistral.ai) | Vibe (formerly Le Chat), including limited chat and coding capabilities | The documented Free account plan has limited included usage; guest access and anonymous quota unverified. API usage is separately billed in Free mode; a plan-backed CLI session is not a generic API allowance. [Vibe help](https://docs.mistral.ai/vibe), [pricing](https://mistral.ai/pricing/), [billing and usage](https://docs.mistral.ai/admin/billing-usage) (checked 2026-12-31). |
| [perplexity.ai](https://perplexity.ai) | Free Standard account searches with automatic model selection | The current account plan lists 3 Pro Searches per day, 1 Research query per month and effectively unlimited basic searches; advanced model choice and image generation are not included. Signed-out access and guest quota unverified. API is separately pay-as-you-go with no complimentary API credits. [Official plan comparison](https://www.perplexity.ai/help-center/en/articles/11187416-which-perplexity-subscription-plan-is-right-for-you) (checked 2026-12-31). |
| [meta.ai](https://www.meta.ai) | `Llama 4` |`Unlimited/Unkown`|
| [groq.com](https://groq.com) | Groq service; free web-chat access not verified | Do not assume API quotas also apply to web chat. The separate developer API listing below describes its documented model-dependent limits. |
| [yupp.ai](https://yupp.ai/) | Too many to list.. | Unlimited, as long as Credits are maintained, earned through feedback on AI Usage `(randomized variable response earnings)`|
| [lobechat.com](https://lobechat.com/) |`gemini-2.5-pro`, `gemini-2.5-flash`, `gemini-2.0-flash-exp-image-generation`, `deepseek-chat`, `deepseek-reasoner`, `kimi-k2-0711-preview`, `gpt-4.1-nano[...]
| [poe.com](https://poe.com) |`Too many to list..`|`3,000 tokens` resets every 24h|
| [origin.eqing.tech](https://origin.eqing.tech/), Backup [site.eqing.tech](https://site.eqing.tech/) |`gpt-4o-mini`, `gpt-4o-mini-image-free`, `gpt-4o-free`, `grok-3-free`, `gemini-2.0-flash-fre[...]
| [huggingface.co](https://huggingface.co/spaces) | Too many to list.. | Unlimited, User Generated Content|
| [claude.ai](https://claude.ai) | Claude free web chat (specific free model IDs not verified) | The free account session allowance resets every five hours; messages depend on demand and additional restrictions may apply. This web chat listing does not establish free API or Claude Code access. [Official free-plan FAQ](https://support.claude.com/en/articles/8114491-get-started-with-claude), [Claude Code plan details](https://support.claude.com/en/articles/11145838-use-claude-code-with-your-pro-max-or-ultra-plan) (checked 2026-12-29). |
| [writesonic.com](https://writesonic.com/chat) | `claude-sonnet-3.5`, `gpt-4o`, `claude-opus`, `claude-3-haiku`, `gpt-4o-mini` | Only available to 150+ Contries, `10,000 premium credits` per mon[...]
| [character.ai](https://character.ai) | `char.ai`| Unlimited, But with wait times, slower response speeds, and the presence of pop-up ads |
| [gemini.google.com](https://gemini.google.com) | Gemini Apps with a personal Google account and no paid AI plan | Compute-based allowance depends on prompts, models, features and conversation length; five-hour refreshes until the weekly limit. Some compute-intensive functions may be unavailable in high demand. Check account usage settings; this is not an API quota. [Official usage limits](https://support.google.com/gemini/answer/16275805?hl=en-GB) (checked 2026-12-31). |
| [copilot.microsoft.com](https://copilot.microsoft.com) | `gpt-5.1` | Unlimited, 1 image per day, with Deep Research enabled and `10+ Group Chats`|
| [chat.deepseek.com](https://chat.deepseek.com) | `deepseek-v3.2`, `deepseek-r1`, `deepseek-coder-v2` | `20k-30k tokens`, Politically Biased |

### Media Generation
#### (Image‑/Video‑/Multimodal)
| Link | Free Models | Limits |
| --- | --- | --- |
| [runwayml.com](https://runwayml.com/ ) | Limited image/video generation tools; available models change | Eligible free accounts receive 125 credits once, with no renewal; free videos have a watermark. More credits require a paid plan. [Official free-plan details](https://help.runwayml.com/hc/en-us/articles/50404627334547-Free-plan-details), [credit eligibility](https://help.runwayml.com/hc/en-us/articles/40521953538451-Where-are-my-Free-Credits) (checked 2026-12-29). |
| [bing.com](https://www.bing.com/images/create) | `dall-e-3`, `mai-image-1`, `gpt-4o`| Unlimited |
| [designer.microsoft.com](https://designer.microsoft.com) | `dall-e-3`| `15-16 montlhy credits`, For Non-Comercial/Personal Use Only|
| [leonardo.ai](https://leonardo.ai) | `leonardo-pheonix`, `leonardo-vision-xl`, `leonardo-diffusion-xl`, `leonardo-lighting-xl`, `leonardo-kino-xl`, `leonardo-anime-xl`, `lucid-origin`, `lucid-r[...]
| [firefly.adobe.com](https://firefly.adobe.com) | `firefly-image-model-5`, `firefly-video-model`, and other pro models| 25 credits one time|
| [pika.art](https://pika.art) | `pika-1.5`, `pika-2.5` | `80 credits` per month (5-8 images per month), with Watermark|
| [suno.com](https://suno.com) | `suno-v4.5-all` | `50 credits` per day (10 Songs per day) |
| [www.udio.com](https://www.udio.com) | Udio music models | `10 credits` per day (3-5 songs per day) |
| [krea.ai](https://www.krea.ai) | `krea-1`, `flux.1-krea`, and other SD/Flux based models | 50 generations per day, with Watermark |
| [app.pixverse.ai](https://app.pixverse.ai) | PixVerse video | 50-60 per day, 540p or 750p output, with Watermark |
| [ideogram.ai](https://ideogram.ai) | `ideogram-3.0`, `ideogram-3.0-turbo` | 10 credits per week (40 images per week), with Watermark |
| [genmo.ai](https://www.genmo.ai) | `mochi-1` | 50 credits per month, with Watermark |

### Voice & Music
| Link | Free Models | Limits |
| --- | --- | --- |
| [elevenlabs.io](https://elevenlabs.io) | ElevenCreative text to speech; specific free models not verified | Free includes 10,000 credits per month, not a guaranteed character count. Free generations cannot be used commercially; publishing free speech output requires title attribution. This is not a verified allowance for live agent calls. [Creative pricing](https://elevenlabs.io/pricing) and [publishing terms](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform) (checked 2027-01-02). |
| [stableaudio.com](https://stableaudio.com) | Stable Audio Open | Short clips, monthly cap |
| [riffusion.com](https://www.riffusion.com) | Riffusion music | Limited generations |
| [uberduck.ai](https://www.uberduck.ai) | Uberduck TTS | Credit based |

### AI IDEs
| Link | Free Models | Limits |
| --- | --- | --- |
| [Rovo Dev Agents](https://www.atlassian.com/software/rovo-dev) | Atlassian developer assistant; specific free model IDs not verified | An activated site on a paid Jira plan includes 350 Rovo Dev credits per member each month, not a standalone free signup or a daily token grant. Free usage stops until the next cycle; paid Standard can bill extra usage. Atlassian plans to migrate the CLI and retire the standalone IDE; the final retirement date is not announced. [Billing](https://support.atlassian.com/subscriptions-and-billing/docs/how-billing-works-for-rovo-dev-standard/), [transition FAQ](https://www.atlassian.com/licensing/rovo-dev) (checked 2027-01-01). |
| [kiro.dev](https://kiro.dev) | Individual Kiro Free: Claude Sonnet 4.5, Claude Haiku 4.5 and selected open-weight models | 50 credits a month for the individual Free plan, shared across supported interfaces, not 50 prompts or a separate API budget. Consumption varies by model and task. Official ACP-compatible IDEs are supported; Kiro Web requires a paid plan. Add-on purchases are unavailable on Free; the Pro trial is a separate upgrade. Routing requests outside native Kiro interfaces through third-party automation harnesses is not permitted. [Pricing and supported interfaces](https://kiro.dev/pricing/), [add-on rules](https://kiro.dev/docs/billing/add-on-credits/) (checked 2027-01-01). |

### Developer APIs & Platforms
| Link | Free Models | Limits |
| --- | --- | --- |
| [console.groq.com](https://console.groq.com/playground) | Selected free-plan text, speech and other models | Model-specific request, token and audio quotas apply; check the organisation's actual limits. Public model table quotas are not a universal allowance. The Developer plan is billed for usage. [Official rate limits](https://console.groq.com/docs/rate-limits), [billing FAQ](https://console.groq.com/docs/billing-faqs) (checked 2026-12-31). |
| [ai.google.dev](https://ai.google.dev) | Eligible Gemini API models on the Free tier | Limited model-dependent project quotas; requests/day reset at midnight Pacific. Free usage may be unavailable for some models or projects. Google generally uses unpaid-service content to improve products, with different data terms for the UK, EEA and Switzerland. Paid Services are required when offering API clients to users in those regions. Do not submit confidential data or assume a public app can use the free tier. [Pricing](https://aistudio.google.com/docs/pricing), [rate limits](https://aistudio.google.com/docs/rate-limits), [terms](https://aistudio.google.com/docs/terms) (checked 2026-12-31). |
| [platform.deepseek.com](https://platform.deepseek.com) | | |
| [www.together.ai](https://www.together.ai) | `Prism-ML/Ternary-Bonsai-27B` is listed at zero standard serverless input/output token rates | A new organisation must purchase at least $15 of credits before inference or API key creation; no signup credits. This is not a no-spend onboarding option. Other models and running dedicated resources can incur charges; auto-recharge is not a spending cap. [Billing](https://docs.together.ai/docs/administration/billing), [model rates](https://docs.together.ai/docs/serverless/models), [spend controls](https://docs.together.ai/docs/administration/spend-controls) (checked 2026-12-31). |
| [replicate.com](https://replicate.com) | Featured models in the Try for Free collection | An account can try selected models without purchasing credit. Continuing after the trial limit requires billing and purchased credit; no recurring free API quota is documented. Prepaid credit is not a hard spending cap: a running prediction can exceed the balance and the remaining amount can be charged. [Free collection](https://replicate.com/collections/try-for-free), [prepaid billing](https://replicate.com/docs/topics/billing/prepaid-credit) (checked 2027-01-02). |
| [www.anthropic.com/api](https://www.anthropic.com/api) | | |
| [platform.openai.com](https://platform.openai.com) | No general free API allowance verified | ChatGPT subscriptions and API billing are separate. Qualifying Pro and Business subscriptions may grant promotional API credits; Plus is excluded from this offer. Check eligibility, limits and remaining credit rather than inferring access from a ChatGPT plan. Token, tool and storage charges may apply. [API billing](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform), [credit eligibility](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions) (checked 2026-12-31). |
| [openrouter.ai](https://openrouter.ai/docs) | `:free` catalog variants (availability changes) | Free variants have a 20 requests/min and 50 requests/day allowance without buying credits; failed attempts count. Higher allowances require credit purchase. No-charge requests require all reachable endpoints to be free and no paid add-ons; paid fallbacks/add-ons can incur charges. Other $0 listings may require a funded account. [Official free models](https://openrouter.ai/collections/free-models/), [free-variant conditions](https://www.openrouter.ai/docs/guides/routing/model-variants/free) (checked 2026-12-29). |
| [developers.cloudflare.com](https://developers.cloudflare.com/workers-ai) | Selected Workers AI hosted models | Workers Free includes 10,000 Neurons/day, reset at 00:00 UTC; Neurons are compute units, not requests or tokens. Further operations fail after the free limit. Some models require paid billing even within the allocation. Workers Paid charges for overage; prepaid AI Gateway credits are also paid. [Official pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) (checked 2026-12-31). |
| [fireworks.ai](https://fireworks.ai) | Free serverless training: GLM 5.3 Flash and Inkling 2 Small; no general free inference allowance verified | Free-tier training and sampling share spare capacity, with one active run per model per account. Ordinary serverless inference is billed per token against prepaid credits. Fire Pass is separate: limited to enabled routes on an active pass for personal non-production coding and closed to new subscriptions. Pass keys do not work with Nexus CLI or the Responses API used by Codex and ChatGPT desktop; do not fall back to a billed standard key. [Training tier](https://docs.fireworks.ai/fine-tuning/training-api/cookbook/free-first-fine-tune), [platform pricing](https://fireworks.ai/pricing), [Fire Pass terms](https://docs.fireworks.ai/firepass) (checked 2027-01-01). |
| [ibm.com](https://www.ibm.com/products/watsonx-ai) | | |
| [huggingface.co](https://huggingface.co/models) | Downloadable model catalogue; hosted Inference Providers are separate | Free accounts now have no included monthly Inference Providers credits; hosted usage requires credit purchase or a paid subscription. PRO includes $2 monthly compute credits; paid organisation credits are shared. Extra usage is billed; local execution has hardware and electricity costs. [Inference pricing](https://huggingface.co/docs/inference-providers/pricing), [billing](https://huggingface.co/docs/hub/billing) (checked 2026-12-31). |
| [ai-sdk.dev](https://ai-sdk.dev) | | |
| [pollinations.ai](https://pollinations.ai/) |**Text:** `amazon-nova-micro`, `gemini-2.5-flash-lite`, `mistral`, `qwen-coder`, `openai`, `openai-fast`, `openai-large`, `gemini-3-flash`, `deepsee[...]
| [llm7.io](https://llm7.io/) |`bidara`, `codestral-2405`, `codestral-2501`, `deepseek-r1-0528`, `elixposearch`, `gpt-4.1-nano-2025-04-14`, `gpt-4o-mini-2024-07-18`, `gpt-o3-2025-04-16`, `grok-3-[...]
| [anyapi.ai](https://anyapi.ai) | `meta-llama/llama-3.3-70b-instruct`, `qwen/qwen3-coder`, `qwen/qwq-32b`, `google/gemma-4-it`, `nvidia/nemotron-3-super`, `mistralai/mistral-small-3.1`, `deepseek/deepseek-chat`, `cohere/north-mini-code`, `liquid/lfm-2.5`, `openai/gpt-oss-120b` and many more open-source models via API key | 20 req/min, 200 req/day, no credit card required |
| [developer.puter.com](https://developer.puter.com/tutorials/free-unlimited-ai-api/) also [introduction](https://docs.puter.com/introduction/)|Too many to list..|None usage is account based|

---

## Contributing

Contributions are welcome. Please open an issue or pull request to add a service or update existing information. Ensure all additions follow the established format.

Use single-line inline Markdown links or images with a plain HTTP(S) destination, as in the existing tables. The dependency-free checker intentionally supports this directory format, not arbitrary Markdown. Explicit web URLs in raw, reference, or HTML links, single-line code spans, fenced examples, or HTML comments are refused before any request. Percent-encode destination characters that are also Markdown delimiters. The directory input is limited to 1 MiB and 512 link occurrences. The HTTPS safety policy still applies independently to every extracted target.


> [!WARNING]
> **Use these services at your own risk.**
>
>   Assume that anything you type (prompts, files, personal details) is logged, stored, or shared.  
>   Do **not** send sensitive or confidential information unless you fully trust the operator.
>
> **Reliability** – Free services disappear, rate-limit, or change their models without notice.  
>   Never depend on them for production workloads, academic citations, or long-term storage.
>
> The maintainer of this repository has **no affiliation** with the listed sites and cannot guarantee their safety, legality, quality, or continued availability.

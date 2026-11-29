"""Server-side calls to the LLM through OpenRouter.

The browser never talks to OpenRouter: views call `advisor_tip` or
`diploma_citation`, which read the API key from the environment
(settings.OPENROUTER_API_KEY). Any failure
(missing key, network error, timeout, bad response) raises AdvisorUnavailable
so the view can show a friendly message instead of crashing.

Tests must mock `request_completion` (or urllib's urlopen); they never make a
real network call.
"""

import json
import logging
import urllib.error
import urllib.request

from django.conf import settings

from .minigames import MINIGAMES
from .schools import LOCATION_NAMES

logger = logging.getLogger(__name__)

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
REQUEST_TIMEOUT_SECONDS = 15
MAX_TIP_CHARS = 500

SYSTEM_PROMPT = (
    "You are the Dean of Grad School Party, a light-hearted campus game set at six Yale "
    "graduate schools (SOM, Medicine, Art, Law, Environment, Drama). Players earn credits "
    "by playing each school's minigame, plus social credits at Gryphon's Pub. Give the player one short, upbeat, specific tip "
    "(at most two sentences, under 60 words) about which school to visit next and why. "
    "A school is passed when the player's best round reaches its pass mark; passing all six "
    "means graduation. If the player has results, mention one specific result by game name "
    "and score. Plain text only, no lists or markdown."
)

CITATION_SYSTEM_PROMPT = (
    "You write the citation on a comedic diploma from Grad School Party, a light-hearted "
    "campus game where players pass six Yale graduate schools by playing a minigame at each. "
    "Write one or two sentences, under 50 words, warm and funny, in the voice of a pompous but "
    "affectionate dean, honoring the graduate for their achievements. Mention at least one "
    "specific game and score from their results. Plain text only, no quotation marks, lists, "
    "or markdown."
)

# Shown on the diploma when the LLM can't write a citation (no key, network error, etc.).
FALLBACK_CITATION = (
    "For surviving finals at six schools, one library, and at least one last call, "
    "with distinction and only minor costume malfunctions."
)


class AdvisorUnavailable(Exception):
    """The LLM could not produce a tip right now."""


def request_completion(messages):
    """POST a chat completion to OpenRouter and return the reply text."""
    api_key = settings.OPENROUTER_API_KEY
    if not api_key:
        raise AdvisorUnavailable("OPENROUTER_API_KEY is not set")

    body = json.dumps(
        {"model": settings.OPENROUTER_MODEL, "messages": messages, "max_tokens": 150}
    ).encode()
    request = urllib.request.Request(
        OPENROUTER_URL,
        data=body,
        method="POST",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "X-Title": "Grad School Party",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
            payload = json.load(response)
        text = payload["choices"][0]["message"]["content"]
    except (urllib.error.URLError, TimeoutError, ValueError, KeyError, IndexError, TypeError) as exc:
        raise AdvisorUnavailable(f"OpenRouter request failed: {exc!r}") from exc

    text = (text or "").strip()
    if not text:
        raise AdvisorUnavailable("OpenRouter returned an empty reply")
    return text[:MAX_TIP_CHARS]


def _describe_player(profile):
    if profile is None:
        return "The player has not picked a home school yet."
    return (
        f"The player's home school is {profile.get_home_school_display()} "
        f"and their avatar is a {profile.get_avatar_display()}."
    )


def describe_results(results):
    """One line per minigame: best and most recent score, and the pass mark if there is one.

    `results` maps place slug -> {"total", "best", "latest"} (see core.progress).
    """
    played, unplayed = [], []
    for slug, name in LOCATION_NAMES.items():
        game = MINIGAMES.get(slug)
        if game is None:
            continue
        label = f"{game['title']} ({name})"
        if slug not in results:
            unplayed.append(label)
            continue
        line = f"{label}: best {results[slug]['best']}, most recent {results[slug]['latest']}"
        if "pass_score" in game:
            status = "passed" if results[slug]["best"] >= game["pass_score"] else "not passed yet"
            line += f", pass mark {game['pass_score']} ({status})"
        played.append(line)
    text = "Minigame results: " + ("; ".join(played) if played else "none yet") + "."
    if unplayed:
        text += " Not played yet: " + ", ".join(unplayed) + "."
    return text


def build_messages(profile, credits, results=None):
    """Describe the player's progress to the model. `credits` maps school slug -> total."""
    progress = ", ".join(f"{name}: {credits.get(slug, 0)}" for slug, name in LOCATION_NAMES.items())
    content = f"{_describe_player(profile)} Credits so far by school: {progress}. {describe_results(results or {})}"
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": content},
    ]


def advisor_tip(profile, credits, results=None):
    """Return a short tip for this player, or raise AdvisorUnavailable."""
    try:
        return request_completion(build_messages(profile, credits, results))
    except AdvisorUnavailable as exc:
        logger.warning("Advisor tip unavailable: %s", exc)
        raise


def build_citation_messages(username, profile, results):
    content = f"The graduate is {username}. {_describe_player(profile)} {describe_results(results)}"
    return [
        {"role": "system", "content": CITATION_SYSTEM_PROMPT},
        {"role": "user", "content": content},
    ]


def diploma_citation(username, profile, results):
    """Return a short diploma citation for this graduate, or raise AdvisorUnavailable."""
    try:
        return request_completion(build_citation_messages(username, profile, results))
    except AdvisorUnavailable as exc:
        logger.warning("Diploma citation unavailable: %s", exc)
        raise

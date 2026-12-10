from django import template

from core.schools import AVATAR_EMOJI, AVATAR_OUTFITS

register = template.Library()


@register.filter
def avatar_emoji(slug):
    return AVATAR_EMOJI.get(slug, "")


@register.filter
def avatar_outfit(slug):
    return AVATAR_OUTFITS.get(slug, "")

from django.contrib import admin

from .models import ErrorEvent


@admin.register(ErrorEvent)
class ErrorEventAdmin(admin.ModelAdmin):
    list_display = ["exception_type", "location", "count", "last_seen", "resolved_at"]
    list_filter = ["resolved_at"]
    search_fields = ["exception_type", "message", "location", "path"]
    readonly_fields = [f.name for f in ErrorEvent._meta.fields if f.name != "resolved_at"]

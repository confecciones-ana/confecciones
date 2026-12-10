
from django.urls import path
from .views import AuthHealthView, CurrentUserView

urlpatterns = [
    path("health/", AuthHealthView.as_view(), name="auth-health"),
    path("me/", CurrentUserView.as_view(), name="current-user"),
]

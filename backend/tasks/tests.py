from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Task


class HealthCheckTests(APITestCase):
    def test_health_endpoint(self):
        response = self.client.get(reverse("health-check"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], "ok")


class TaskAPITests(APITestCase):
    def test_create_list_update_delete_task(self):
        # Create
        create_resp = self.client.post(
            reverse("task-list"),
            {"title": "Deploy MySQL", "description": "Start container", "completed": False},
            format="json",
        )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        task_id = create_resp.data["id"]

        # List
        list_resp = self.client.get(reverse("task-list"))
        self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_resp.data), 1)
        self.assertEqual(list_resp.data[0]["title"], "Deploy MySQL")

        # Update
        patch_resp = self.client.patch(
            reverse("task-detail", args=[task_id]),
            {"completed": True},
            format="json",
        )
        self.assertEqual(patch_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(patch_resp.data["completed"])

        # Delete
        del_resp = self.client.delete(reverse("task-detail", args=[task_id]))
        self.assertEqual(del_resp.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(Task.objects.count(), 0)

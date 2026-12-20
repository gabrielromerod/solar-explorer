"""Verify existing project limits without changing Google's quota overrides."""

import json
import os
import re
import subprocess
import urllib.request

project = os.environ.get("TF_VAR_project_id", "")
if not re.fullmatch(r"[a-z][a-z0-9-]{4,28}[a-z0-9]", project):
    raise SystemExit("Set TF_VAR_project_id to the Google Cloud project ID.")
# Exact Service Usage metrics. Building Insights offers no daily override.
limits = [
    ("maps-backend", "billable_default", "d", 300),
    ("places", "AutocompletePlacesRequest", "d", 300),
    ("geocoding-backend", "v4/geocode_address_requests", "d", 100),
    ("solar", "FindClosestBuildingInsights", "min", 5),
]
token = subprocess.check_output(["gcloud", "auth", "print-access-token"], text=True).strip()
for service, metric, period, ceiling in limits:
    api = service + ".googleapis.com"
    url = f"https://serviceusage.googleapis.com/v1beta1/projects/{project}/services/{api}/consumerQuotaMetrics?view=FULL&pageSize=200"
    request = urllib.request.Request(url, headers={"Authorization": "Bearer " + token})
    with urllib.request.urlopen(request, timeout=20) as response:
        data = json.load(response)
    values = [
        int(bucket["effectiveLimit"])
        for item in data["metrics"] if item["metric"] == f"{api}/{metric}"
        for limit in item["consumerQuotaLimits"] if limit["unit"] == f"1/{period}/{{project}}"
        for bucket in limit["quotaBuckets"] if not bucket.get("dimensions")
    ]
    if len(values) != 1 or not 0 <= values[0] <= ceiling:
        raise SystemExit(f"Review {api}/{metric} before deployment")
    print(f"{api}/{metric}: {values[0]} per {period}")

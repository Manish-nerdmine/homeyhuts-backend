#!/bin/bash

echo "Using TOKEN: $TOKEN"

# Change directory to .github/workflows
cd .github/workflows

# Retrieve GitHub token from secrets
TOKEN="$TOKEN"

trigger_workflow() {
    local workflow_name="$1"
    echo "Triggering workflow: $workflow_name"
    curl -X POST \
      -H "Authorization: Bearer $TOKEN" \
      -H "Accept: application/vnd.github.v3+json" \
      "https://api.github.com/repos/HomeyHuts/homeyhuts-backend/actions/workflows/$workflow_name/dispatches" \
      -d '{"ref": "uat"}'
}

trigger_workflow "uat-auth.yml"
trigger_workflow "uat-booking.yml"
trigger_workflow "uat-campaign.yml"
trigger_workflow "uat-channelManagerX.yml"
trigger_workflow "uat-cms.yml"
trigger_workflow "uat-file.yml"
trigger_workflow "uat-lms.yml"
trigger_workflow "uat-notification.yml"
trigger_workflow "uat-property.yml"
trigger_workflow "uat-travelAgent.yml"
trigger_workflow "uat-schedule.yml"
trigger_workflow "uat-hostItYourself.yml"

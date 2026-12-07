export default {
  "pickup": {
    "introduction": [
      "As the parent or legal guardian of the child identified in this application, I may designate additional individuals who are authorized to pick up my child from Heart to Heart Enrichment Center.",
      "Only individuals affirmatively authorized by a parent or legal guardian with the legal authority to grant such permission may pick up the child, subject to applicable custody orders, legal restrictions and the center's child-release procedures.",
      "Authorized individuals may be required to present valid photo identification before the child is released.",
      "I understand that listing an individual as an emergency contact does not, by itself, authorize that individual to pick up my child.",
      "I am responsible for notifying the Director promptly in writing of any additions, changes or withdrawals of pickup authorization.",
      "Pickup authorization does not grant legal custody, medical decision-making authority or any other parental rights."
    ]
  },
  "ui": {
    "pickupFromContact": "Added from emergency contact {n} ({name}), whom you marked Yes for release in {step}. Review these details, correct anything that is wrong and then authorize this person.",
    "pickupContactChanged": "The details of emergency contact {n} changed, so this entry was updated. Review it and authorize this person again.",
    "pickupNameReview": "We could not tell which part of “{name}” is the first name and which is the last name. Check both fields and correct them if needed.",
    "pickupNameConfirm": "The first and last name are correct",
    "pickupNoLongerReleased": "This person is no longer marked Yes for release as an emergency contact, so the authorization was removed. Authorize them again only if they may pick up your child; otherwise remove this entry.",
    "pickupContactRef": "emergency contact {n} ({name})",
    "pickupTitle": "Authorized Pickup Persons",
    "pickupAdd": "+ Add Authorized Pickup Person",
    "pickupAuthorization": "I authorize the individual identified above to pick up my child from Heart to Heart Enrichment Center, subject to the center's child-release procedures and applicable legal restrictions.",
    "pickupEmergencyRelease": "May we release your child to this emergency contact? If you select Yes, add and authorize the same person in Authorized Pickup Persons using the same name and phone number.",
    "pickupCustodyReview": "Staff review required. Verify the current authorized pickup list and applicable custody restrictions before releasing the child."
  },
  "f": {
    "pu.none": "I am not designating any additional authorized pickup persons at this time.",
    "pu.last": "Last Name",
    "pu.first": "First Name",
    "pu.phone": "Phone Number",
    "pu.relationship": "Relationship to Child",
    "pu.relationshipOther": "Describe the Relationship to the Child",
    "pu.email": "Email Address",
    "pu.authorized": "Individual Pickup Authorization"
  },
  "o": {
    "pu.relationship": {
      "grandparent": "Grandparent",
      "aunt-uncle": "Aunt or uncle",
      "sibling": "Sibling",
      "other-relative": "Other relative",
      "family-friend": "Family friend",
      "neighbor": "Neighbor",
      "caregiver": "Caregiver",
      "other": "Other"
    }
  },
  "err": {
    "pickupEmergencyMatchNamed": "You marked Yes for release in {step} for {contacts}, but no entry here has the same name and phone number. Correct and authorize that person’s entry, or go back to {step} and select No.",
    "pickupNoneReleased": "You marked Yes for release in {step} for {contacts}, so you cannot also confirm that you are not designating any pickup persons. Clear that statement, or go back to {step} and select No for that contact.",
    "pickupNameReview": "Check the first and last name copied from the emergency contact, then confirm them.",
    "pickupAuthorize": "Select the authorization for this person after reviewing their details.",
    "pickupChoice": "Add and authorize at least one person or select the statement confirming no additional persons.",
    "pickupConflict": "Remove the pickup entries or clear the no-additional-persons selection.",
    "pickupEmergencyMatch": "Add and authorize each emergency contact marked Yes for release, using the same name and phone number. If you do not authorize release to that contact, go back and select No."
  }
};

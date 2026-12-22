---
layout: layouts/base.njk
title: Membership
---

<div class="prose">

# Membership

Membership of {{ club.name }} costs **{{ club.membership.fee }} per {{ club.membership.period }}**. The subscriptions go towards the cost of hiring the hall and allow you to exhibit within the annual exhibition. We also run workshops throughout the year and these are subsidised with your membership.

## How to join

1. Come along to the club on a **{{ club.meetings.day }} evening, {{ club.meetings.start }}–{{ club.meetings.end }}**, at {{ club.meetings.venue }}. We allow potential new members a free evening for you to meet the members and get a feel for if you are interested. Your welcome to a coffee/tea while you chat!
2. Or email us at [{{ club.email }}](mailto:{{ club.email }}) and we will get back to you.

## What you get

- A place to paint and draw every {{ club.meetings.day }} evening in the company of other local artists.
- Chance to meet and learn from experienced artists who use a variety of medium.
- The chance to take part in the club's annual exhibition and other events (see the [calendar](/events/)).

{% if club.showArtists %}
### Artist promotion (small additional fee)

- A page in the [artists section](/artists/) of this website to show your work and receive commission enquiries
{% endif %}

</div>


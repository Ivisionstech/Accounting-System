{{-- Sign in / Sign up ka switch (sirf tab dikhta hai jab sign up on ho) --}}
@if (config('signup.enabled'))
<nav class="ax-tabs" data-active="{{ $active }}">
    <i class="ax-ink"></i>
    <a href="/login" class="{{ $active === 'login' ? 'on' : '' }}">Sign in</a>
    <a href="/signup" class="{{ $active === 'signup' ? 'on' : '' }}">Sign up</a>
</nav>
@endif
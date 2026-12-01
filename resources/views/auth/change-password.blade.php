@extends('auth.layout')

@section('title', 'Set your password')

@section('form')
<form class="ax-form @if ($errors->any()) shake @endif" method="POST" action="/password/change" id="authForm" novalidate>
    @csrf
    <h1 class="ax-title">Set your own password</h1>
    <p class="ax-sub">You logged in with a temporary password. Choose a new one to continue.</p>

    <div class="ax-field">
        <label>Temporary password <span>*</span></label>
        <div class="ax-input @error('current_password') bad @enderror">
            <input type="password" name="current_password" maxlength="100" placeholder="The password you were given" autocomplete="current-password" data-required="Enter the temporary password" autofocus>
            <i class="fa-solid fa-key"></i>
        </div>
        <small class="ax-err" @error('current_password') data-server @enderror>@error('current_password') {{ $message }} @enderror</small>
    </div>

    <div class="ax-field">
        <label>New password <span>*</span></label>
        <div class="ax-input @error('password') bad @enderror">
            <input type="password" name="password" maxlength="100" placeholder="8+ characters, letters and numbers" autocomplete="new-password" data-required="Choose a new password">
            <i class="fa-solid fa-lock"></i>
        </div>
        <small class="ax-err" @error('password') data-server @enderror>@error('password') {{ $message }} @enderror</small>
    </div>

    <div class="ax-field">
        <label>Confirm new password <span>*</span></label>
        <div class="ax-input">
            <input type="password" name="password_confirmation" maxlength="100" placeholder="Type it again" autocomplete="new-password" data-required="Type the new password again">
            <i class="fa-solid fa-shield-halved"></i>
        </div>
        <small class="ax-err"></small>
    </div>

    <button type="submit" class="ax-btn" id="authBtn"><span>Save and continue</span><i class="fa-solid fa-arrow-right"></i></button>
</form>

<form method="POST" action="/logout" class="ax-foot" style="position:absolute;bottom:18px;left:0;right:0;text-align:center;">
    @csrf
    <button type="submit" style="background:none;border:none;color:inherit;cursor:pointer;text-decoration:underline;font:inherit;">Log out</button>
</form>
@endsection
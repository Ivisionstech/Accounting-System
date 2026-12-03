<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Sign up on / off
    |--------------------------------------------------------------------------
    | true: login page par "Sign up" dikhta hai (account owner ke approve karne par chalta hai).
    | false: sign up band, sirf owner Users page se naye user banata hai.
    | .env mein ALLOW_SIGNUP=false likh kar band kar sakte hain.
    */
    'enabled' => env('ALLOW_SIGNUP', true),

];
<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\AccountTransaction;
use App\Models\Invoice;
use App\Models\Purchase;
use Carbon\Carbon;
use Illuminate\Http\Request;

// Bell (upar ki ghanti) ke liye: jo cheezein dhyan mangti hain, sirf un modules ki jin ka user ko access hai
class NotificationController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $today = Carbon::today();
        $soon = $today->copy()->addDays(7)->toDateString();
        $items = [];

        $names = function ($rows, $field) {
            return $rows->pluck($field)->filter()->unique()->take(2)->implode(' and ');
        };

        if ($user->hasPermission('sales')) {
            // Sirf wahi invoices jin ki due date guzar chuki ya agle 7 din mein hai
            $open = Invoice::with(['items', 'payments', 'customer'])
                ->where('due', '<=', $soon)
                ->get()
                ->filter(function ($i) { return $i->balance() > 0; });

            $overdue = $open->filter(function ($i) use ($today) { return Carbon::parse($i->due)->lt($today); });
            $dueSoon = $open->reject(function ($i) use ($today) { return Carbon::parse($i->due)->lt($today); });

            if ($overdue->count() > 0) {
                $n = $overdue->count();
                $items[] = [
                    'id' => 'inv-overdue', 'icon' => 'fa-file-invoice', 'tone' => 'red', 'href' => '/invoices',
                    'title' => $n . ($n === 1 ? ' invoice is overdue' : ' invoices are overdue'),
                    'sub' => 'Waiting from ' . $names($overdue, 'customer.name'),
                    'amount' => round($overdue->sum(function ($i) { return $i->balance(); }), 2),
                ];
            }

            if ($dueSoon->count() > 0) {
                $n = $dueSoon->count();
                $items[] = [
                    'id' => 'inv-soon', 'icon' => 'fa-hourglass-half', 'tone' => 'orange', 'href' => '/invoices',
                    'title' => $n . ($n === 1 ? ' invoice is due this week' : ' invoices are due this week'),
                    'sub' => 'To receive from ' . $names($dueSoon, 'customer.name'),
                    'amount' => round($dueSoon->sum(function ($i) { return $i->balance(); }), 2),
                ];
            }
        }

        if ($user->hasPermission('purchases')) {
            $open = Purchase::with(['items', 'payments', 'vendor'])
                ->where('due', '<=', $soon)
                ->get()
                ->filter(function ($p) { return $p->balance() > 0; });

            $overdue = $open->filter(function ($p) use ($today) { return Carbon::parse($p->due)->lt($today); });
            $dueSoon = $open->reject(function ($p) use ($today) { return Carbon::parse($p->due)->lt($today); });

            if ($overdue->count() > 0) {
                $n = $overdue->count();
                $items[] = [
                    'id' => 'pur-overdue', 'icon' => 'fa-cart-shopping', 'tone' => 'red', 'href' => '/purchases',
                    'title' => $n . ($n === 1 ? ' purchase is overdue' : ' purchases are overdue'),
                    'sub' => 'Owed to ' . $names($overdue, 'vendor.name'),
                    'amount' => round($overdue->sum(function ($p) { return $p->balance(); }), 2),
                ];
            }

            if ($dueSoon->count() > 0) {
                $n = $dueSoon->count();
                $items[] = [
                    'id' => 'pur-soon', 'icon' => 'fa-truck', 'tone' => 'orange', 'href' => '/purchases',
                    'title' => $n . ($n === 1 ? ' vendor payment is due this week' : ' vendor payments are due this week'),
                    'sub' => 'To pay ' . $names($dueSoon, 'vendor.name'),
                    'amount' => round($dueSoon->sum(function ($p) { return $p->balance(); }), 2),
                ];
            }
        }

        if ($user->hasPermission('inventory')) {
            // Sidebar ke badge wala wahi hisaab, taake numbers kabhi alag na hon
            $stock = app(InventoryController::class)->summary()->getData(true);
            $out = (int) ($stock['out'] ?? 0);
            $low = (int) ($stock['low'] ?? 0);

            if ($out + $low > 0) {
                $parts = [];
                if ($out > 0) { $parts[] = $out . ' out of stock'; }
                if ($low > 0) { $parts[] = $low . ' running low'; }

                $items[] = [
                    'id' => 'stock', 'icon' => 'fa-boxes-stacked', 'tone' => $out > 0 ? 'red' : 'orange',
                    'href' => '/inventory?filter=attention',
                    'title' => implode(' and ', $parts),
                    'sub' => 'Products that need to be restocked',
                    'amount' => null,
                ];
            }
        }

        if ($user->hasPermission('accounts')) {
            try {
                $cash = Account::cash();

                // Sirf tab jab cash ka kabhi koi len den hua ho, warna naye business par hamesha dikhta rahe
                if ($cash->balance() <= 0 && AccountTransaction::where('account_id', $cash->id)->exists()) {
                    $items[] = [
                        'id' => 'cash-empty', 'icon' => 'fa-money-bill-wave', 'tone' => 'orange', 'href' => '/cash',
                        'title' => 'Cash in hand is empty',
                        'sub' => 'Add money, or move it from a bank',
                        'amount' => null,
                    ];
                }
            } catch (\Throwable $e) {
                // Cash account na mile to bas is item ko chhor do
            }
        }

        // Laal pehle, phir narangi
        usort($items, function ($a, $b) {
            return ($a['tone'] === 'red' ? 0 : 1) <=> ($b['tone'] === 'red' ? 0 : 1);
        });

        return response()->json(['items' => $items, 'count' => count($items)]);
    }
}
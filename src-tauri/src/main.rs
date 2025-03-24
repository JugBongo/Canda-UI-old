#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use libc;
use obfstr::obfstr;
use std::io::{self, Write};
use std::process;
use tauri::Listener;
use tauri::Manager;
use window_vibrancy::{apply_vibrancy, NSVisualEffectMaterial, NSVisualEffectState};

fn main() {
    std::thread::spawn(|| loop {
        protect_memory();
        if detect_debugger() || check_environment() {
            println!("Decompiler detected, exiting... (1)");
            io::stdout().flush().unwrap();
            process::exit(1);
        }
        std::thread::sleep(std::time::Duration::from_secs(1));
    });

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let window = app.get_webview_window(obfstr!("main")).unwrap();

            #[cfg(target_os = "macos")]
            {
                apply_vibrancy(
                    &window,
                    NSVisualEffectMaterial::HudWindow,
                    Some(NSVisualEffectState::FollowsWindowActiveState),
                    Some(15.0),
                )
                .expect(obfstr!(
                    "Unsupported platform! 'apply_vibrancy' is only supported on macOS"
                ));
            }

            window.listen("check_integrity", move |_| {
                if detect_debugger() || check_environment() {
                    println!("Your enviroment sus gang, ima have to kms 💔");
                    io::stdout().flush().unwrap();
                    process::exit(1);
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(target_os = "macos")]
fn detect_debugger() -> bool {
    use libc::{c_void, ptrace, sysctl, PT_DENY_ATTACH};
    use std::ptr;

    unsafe {
        if ptrace(PT_DENY_ATTACH, 0, ptr::null_mut(), 0) == -1 {
            println!("Decompiler detected, exiting... (2)");
            io::stdout().flush().unwrap();
            std::thread::sleep(std::time::Duration::from_secs(1));
            return true;
        }
    }

    let mut size = 0_usize;
    let mut mib: [i32; 4] = [
        libc::CTL_KERN,
        libc::KERN_PROC,
        libc::KERN_PROC_PID,
        process::id() as i32,
    ];

    unsafe {
        sysctl(
            mib.as_mut_ptr(),
            4,
            ptr::null_mut(),
            &mut size as *mut usize,
            ptr::null_mut(),
            0,
        );

        let mut buffer = vec![0u8; size];

        if sysctl(
            mib.as_mut_ptr(),
            4,
            buffer.as_mut_ptr() as *mut c_void,
            &mut size as *mut usize,
            ptr::null_mut(),
            0,
        ) == -1
        {
            return false;
        }

        let traced_bit = 0x800;
        let flags = *(buffer.as_ptr().add(0x68) as *const i32);
        (flags & traced_bit) != 0
    }
}

#[cfg(not(target_os = "macos"))]
fn detect_debugger() -> bool {
    true
}

#[cfg(target_os = "macos")]
fn check_environment() -> bool {
    use std::process::Command;

    let suspicious_processes = [
        "Binary Ninja",
        "Hopper",
        "ida64",
        "ida32",
        "Ghidra",
        "lldb",
        "gdb",
        "radare2",
        "strace",
        "dtrace",
    ];

    if let Ok(output) = Command::new("ps").arg("aux").output() {
        let process_list = String::from_utf8_lossy(&output.stdout);
        for process in &suspicious_processes {
            if process_list.contains(process) {
                return true;
            }
        }
    }
    false
}

#[cfg(target_os = "macos")]
use libc::mlockall;
pub fn protect_memory() {
    unsafe {
        mlockall(libc::MCL_CURRENT | libc::MCL_FUTURE);
    }
}

